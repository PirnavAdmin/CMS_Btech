using System.Data;
using BTech.DTOs.Fees;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class AccountingRepository(ITenantConnectionFactory connections)
{
    public async Task<object> Run(long college, long actor, string permission, Func<Session, Task<object>> operation, CancellationToken ct)
    {
        await using var db = await connections.OpenConnectionAsync(ct);
        await using var tx = await db.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        try
        {
            // Serialize changes per college, including competing fiscal-period and posting decisions.
            if (permission != "view")
                await db.QuerySingleAsync<long>(new CommandDefinition(
                    "SELECT college_id FROM colleges WHERE college_id=@college FOR UPDATE",
                    new { college }, tx, cancellationToken:ct));
            var allowed = await db.QuerySingleOrDefaultAsync<BookAccess>(new CommandDefinition("""
                SELECT user_id AS UserId,can_submit AS CanSubmit,can_review AS CanReview FROM acct_access WHERE college_id=@college AND user_id=@actor
                AND (@permission='view' OR (@permission='submit' AND can_submit=1)
                     OR (@permission='review' AND can_review=1))
                """, new { college, actor, permission }, tx, cancellationToken:ct));
            // Cashbook shares the fees key. Require the grant on the finance role itself,
            // never on an unrelated role held by the same user. Do not persist derived access.
            if (allowed is null && permission == "view")
            {
                const string financeViewSql = """
                    SELECT EXISTS (
                        SELECT 1 FROM users u
                        JOIN user_roles ur ON ur.user_id=u.user_id AND ur.status=1 AND ur.removed_at IS NULL
                        JOIN roles r ON r.role_id=ur.role_id AND r.status=1 AND r.deleted_at IS NULL
                        JOIN permission_modules pm ON pm.module_key='fees' AND pm.status=1
                        LEFT JOIN role_permissions local_grant ON local_grant.role_id=r.role_id
                            AND local_grant.college_id=@college AND local_grant.module_key=pm.module_key
                        LEFT JOIN role_permissions base_grant ON base_grant.role_id=r.role_id
                            AND base_grant.college_id IS NULL AND base_grant.module_key=pm.module_key
                        LEFT JOIN user_module_permissions personal ON personal.user_id=u.user_id
                            AND personal.college_id=@college AND personal.module_key=pm.module_key
                        WHERE u.user_id=@actor AND u.college_id=@college
                          AND (r.college_id IS NULL OR r.college_id=@college)
                          AND r.role_code IN ('FINANCE_OFFICER','ACCOUNTANT',
                              CONCAT('COLLEGE_',@college,'_FINANCE_OFFICER'),CONCAT('COLLEGE_',@college,'_ACCOUNTANT'))
                          AND IF(local_grant.role_permission_id IS NULL,base_grant.can_view,local_grant.can_view)=1
                          AND COALESCE(personal.can_view,1)=1
                    )
                    """;
                if (await db.ExecuteScalarAsync<bool>(new CommandDefinition(financeViewSql,
                    new { college, actor }, tx, cancellationToken:ct)))
                    allowed = new BookAccess { UserId = actor };
            }
            if (allowed is null) throw new ContractException(403,"ACCOUNTING_ACCESS","Accounting grant required.");
            // Pin the book to the college currency on first submission. A settings
            // change cannot silently relabel posted history or mix currencies.
            var book = await db.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
                "SELECT currency_code FROM acct_records WHERE college_id=@college ORDER BY id LIMIT 1",
                new {college},tx,cancellationToken:ct));
            book ??= await db.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
                "SELECT currency_code FROM acct_workflows WHERE college_id=@college ORDER BY id LIMIT 1",
                new {college},tx,cancellationToken:ct));
            if (permission != "view")
            {
                var currency = await db.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
                    "SELECT UPPER(TRIM(currency_code)) FROM colleges WHERE college_id=@college",
                    new {college},tx,cancellationToken:ct));
                if (currency is not {Length:3} || !currency.All(char.IsAsciiLetterUpper) ||
                    (book != null && book != currency))
                    throw new ContractException(409,"BOOK_CURRENCY","Check the college and ledger currency before writing.");
                book = currency;
            }
            var result = await operation(new Session(db, tx, college, actor, book, allowed, ct));
            await tx.CommitAsync(ct);
            return result;
        }
        catch (MySqlException e) when (e.Number is 1146 or 1305)
        {
            throw new ContractException(503,"ACCOUNTING_SCHEMA","Accounting is not installed for this college. Contact your administrator.");
        }
        catch (MySqlException e) when (e.Number is 1062 or 1213 or 1205)
        {
            throw new ContractException(409,"ACCOUNTING_CONFLICT",
                e.Number == 1062 ? "Code already exists in this register." : "Concurrent change. Refresh and retry.");
        }
        catch (MySqlException e) when (e.Number is 1452 or 3819 or 1644)
        {
            throw new ContractException(400,"ACCOUNTING_REFERENCE","Invalid accounting reference, period or journal classification.");
        }
    }

    public sealed class BookAccess
    {
        public long UserId { get; set; }
        public bool CanSubmit { get; set; }
        public bool CanReview { get; set; }
    }

    public sealed class Session(MySqlConnection db, MySqlTransaction tx, long college, long actor, string? currency, BookAccess access, CancellationToken ct)
    {
        public BookAccess Access => access;
        public async Task<List<T>> Rows<T>(string sql,object? args=null) =>
            (await db.QueryAsync<T>(Command(sql,args))).AsList();
        public Task<long> Insert(string sql,object args) =>
            db.ExecuteScalarAsync<long>(Command(sql+"; SELECT LAST_INSERT_ID()",args));
        public string? Currency { get; } = currency;

        private CommandDefinition Command(string sql, object? values = null)
        {
            var args = new DynamicParameters(values);
            args.Add("college", college);
            args.Add("actor", actor);
            return new CommandDefinition(sql, args, tx, cancellationToken:ct);
        }

        public Task<int> Execute(string sql, object values) => db.ExecuteAsync(Command(sql, values));
        public Task<int> Count(string sql, object values) => db.ExecuteScalarAsync<int>(Command(sql, values));

        public Task<long> Create(string kind, AccountingSubmission input) =>
            db.ExecuteScalarAsync<long>(Command("""
                INSERT INTO acct_records(college_id,currency_code,kind,code,description,created_by)
                VALUES(@college,@Currency,@kind,@Code,@Description,@actor);
                SELECT LAST_INSERT_ID();
                """, new { Currency, kind, input.Code, Description=input.Description.Trim() }));

        public async Task<object> RecordEvent(long id, string state, string action, string note)
        {
            var version = await db.ExecuteScalarAsync<long>(Command("""
                UPDATE acct_records SET state=@state WHERE college_id=@college AND id=@id;
                INSERT INTO acct_events(college_id,record_id,actor_id,action_name,new_state,note)
                VALUES(@college,@id,@actor,@action,@state,@note);
                SELECT LAST_INSERT_ID();
                """, new { id,state,action,note }));
            return new AccountingChange(id, state, version);
        }

        public sealed record Current(string Kind, string State, long CreatedBy, long LastActor, long Version);

        public async Task<Current> CurrentRecord(long id) =>
            await db.QuerySingleOrDefaultAsync<Current>(Command("""
                SELECT r.kind AS Kind,r.state AS State,r.created_by AS CreatedBy,e.actor_id AS LastActor,e.event_id AS Version
                FROM acct_records r JOIN acct_events e ON e.college_id=r.college_id AND e.record_id=r.id
                WHERE r.college_id=@college AND r.id=@id ORDER BY e.event_id DESC LIMIT 1
                """,new { id })) ?? throw new ContractException(404,"ACCOUNTING_RECORD","Record not found.");

        public async Task<object> History(long id)
        {
            await CurrentRecord(id);
            return (await db.QueryAsync(Command("""
                SELECT event_id AS version,actor_id AS actorId,action_name AS action,new_state AS state,note,recorded_at AS recordedAt
                FROM acct_events WHERE college_id=@college AND record_id=@id ORDER BY event_id
                """,new { id }))).AsList();
        }

        public async Task<object> Lines(long id)
        {
            if ((await CurrentRecord(id)).Kind != "journals")
                throw new ContractException(404,"JOURNAL","Journal not found.");
            return (await db.QueryAsync(Command("""
                SELECT line_no AS lineNo,account_id AS accountId,debit,credit,budget_id AS budgetId,flow_class AS flowClass
                FROM acct_lines WHERE college_id=@college AND journal_id=@id ORDER BY line_no
                """,new { id }))).AsList();
        }

        public async Task<object> Register(string kind, AccountingPage page)
        {
            // Only literal projections and table names selected below enter the SQL.
            var (fields,join) = kind switch
            {
                "periods" => (",d.starts_on AS startsOn,d.ends_on AS endsOn", "acct_periods"),
                "accounts" => (",d.category,d.is_cash AS isCash", "acct_accounts"),
                "investments" => (",d.institution,d.instrument,d.principal,d.starts_on AS startsOn,d.matures_on AS maturesOn", "acct_investments"),
                "observations" => (",d.owner_id AS ownerId,d.due_on AS dueOn,d.evidence_ref AS evidenceRef", "acct_observations"),
                "journals" => (",d.period_id AS periodId,d.entry_date AS entryDate", "acct_journals"),
                "budgets" => ("""
                    ,d.period_id AS periodId,d.fund_id AS fundId,d.account_id AS accountId,d.allocation,
                    (SELECT COALESCE(SUM(l.debit-l.credit),0) FROM acct_lines l
                     JOIN acct_records j ON j.college_id=l.college_id AND j.id=l.journal_id
                     WHERE l.college_id=d.college_id AND l.budget_id=d.id AND j.state='POSTED') AS utilized
                    """, "acct_budgets"),
                "funds" => ("",""),
                _ => throw new ContractException(404,"REGISTER","Unknown accounting register.")
            };
            var detail = join.Length==0 ? "" : $" JOIN {join} d ON d.college_id=r.college_id AND d.id=r.id ";
            var sql = $"""
                SELECT r.id,r.code,r.currency_code AS currencyCode,r.description,r.state,r.created_by AS createdBy,r.created_at AS createdAt,
                    (SELECT MAX(e.event_id) FROM acct_events e WHERE e.college_id=r.college_id AND e.record_id=r.id) AS version
                    {fields}
                FROM acct_records r {detail}
                WHERE r.college_id=@college AND r.kind=@kind ORDER BY r.id DESC
                """;
            return await Page(sql,"SELECT COUNT(*) FROM acct_records WHERE college_id=@college AND kind=@kind",new {kind},page);
        }

        private async Task<object> Page(string sql,string count,object values,AccountingPage page)
        {
            var parameters = new DynamicParameters(values);
            parameters.Add("take",page.PageSize);
            parameters.Add("skip",(long)(page.Page-1)*page.PageSize);
            var total = await db.ExecuteScalarAsync<long>(Command(count, values));
            var rows = await db.QueryAsync(Command(sql+" LIMIT @take OFFSET @skip", parameters));
            var result = new PagedResult<dynamic> { Items=rows.AsList(), TotalCount=total, Page=page.Page, PageSize=page.PageSize };
            return new { result.Items, result.TotalCount, result.Page, result.PageSize, result.TotalPages, access, currencyCode=Currency };
        }

        public Task<object> Ledger(long periodId,long? accountId,AccountingPage page)
        {
            const string from = """
                 FROM acct_journals j JOIN acct_records r ON r.college_id=j.college_id AND r.id=j.id
                 JOIN acct_lines l ON l.college_id=j.college_id AND l.journal_id=j.id
                 JOIN acct_records a ON a.college_id=l.college_id AND a.id=l.account_id
                 WHERE j.college_id=@college AND j.period_id=@periodId AND r.state='POSTED'
                 AND (@accountId IS NULL OR l.account_id=@accountId)
                """;
            return Page("""
                SELECT j.id AS journalId,j.entry_date AS entryDate,r.code,r.description,l.line_no AS lineNo,
                       l.account_id AS accountId,a.code AS accountCode,l.debit,l.credit,l.budget_id AS budgetId,l.flow_class AS flowClass
                """+" "+from+" ORDER BY j.entry_date,j.id,l.line_no","SELECT COUNT(*) "+from,new {periodId,accountId},page);
        }

        public async Task<List<AccountBalance>> Balances(long periodId) =>
            (await db.QueryAsync<AccountBalance>(Command("CALL sp_acct_balances(@college,@periodId)", new {periodId}))).AsList();
    }
}
