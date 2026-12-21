-- Invoked inside the caller's transaction after locking the college and checking permissions.
DROP PROCEDURE IF EXISTS sp_acct_check_journal;
DELIMITER $$
CREATE PROCEDURE sp_acct_check_journal(IN p_college BIGINT, IN p_journal BIGINT)
SQL SECURITY INVOKER
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM acct_journals j
   JOIN acct_periods p ON p.college_id=j.college_id AND p.id=j.period_id
   JOIN acct_records r ON r.college_id=p.college_id AND r.id=p.id
   WHERE j.college_id=p_college AND j.id=p_journal AND r.state='APPROVED'
     AND j.entry_date BETWEEN p.starts_on AND p.ends_on
 ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Period is unavailable or entry date is outside it';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM acct_lines l WHERE l.college_id=p_college AND l.journal_id=p_journal
   GROUP BY l.journal_id HAVING COUNT(DISTINCT l.account_id)>=2 AND SUM(l.debit)=SUM(l.credit)
   AND SUM(CASE WHEN l.flow_class='TRANSFER' THEN l.debit-l.credit ELSE 0 END)=0
 ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Journal or internal cash transfers are unbalanced';
 END IF;
 IF EXISTS (
   SELECT 1 FROM acct_lines l
   JOIN acct_journals j ON j.college_id=l.college_id AND j.id=l.journal_id
   JOIN acct_accounts a ON a.college_id=l.college_id AND a.id=l.account_id
   JOIN acct_records ar ON ar.college_id=a.college_id AND ar.id=a.id
   LEFT JOIN acct_budgets b ON b.college_id=l.college_id AND b.id=l.budget_id
   LEFT JOIN acct_records br ON br.college_id=b.college_id AND br.id=b.id
   WHERE l.college_id=p_college AND l.journal_id=p_journal AND
    (ar.state<>'APPROVED' OR a.is_cash<>(l.flow_class IS NOT NULL)
     OR (l.budget_id IS NOT NULL AND (br.state<>'APPROVED' OR b.period_id<>j.period_id OR b.account_id<>a.id)))
 ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Account, cash classification or budget is invalid';
 END IF;
END$$
DELIMITER ;

DROP PROCEDURE IF EXISTS sp_acct_balances;
DELIMITER $$
CREATE PROCEDURE sp_acct_balances(IN p_college BIGINT, IN p_period BIGINT)
SQL SECURITY INVOKER
BEGIN
 SELECT a.id AS AccountId, ar.code AS Code, ar.description AS Name, a.category AS Category,
   a.is_cash AS IsCash,
   SUM(IF(j.entry_date<p.starts_on,l.debit-l.credit,0)) AS Opening,
   SUM(IF(j.entry_date>=p.starts_on,l.debit,0)) AS Debit,
   SUM(IF(j.entry_date>=p.starts_on,l.credit,0)) AS Credit,
   SUM(IF(j.entry_date>=p.starts_on AND l.flow_class='OPERATING',l.debit-l.credit,0)) AS Operating,
   SUM(IF(j.entry_date>=p.starts_on AND l.flow_class='INVESTING',l.debit-l.credit,0)) AS Investing,
   SUM(IF(j.entry_date>=p.starts_on AND l.flow_class='FINANCING',l.debit-l.credit,0)) AS Financing
 FROM acct_periods p
 JOIN acct_journals j ON j.college_id=p.college_id AND j.entry_date<=p.ends_on
 JOIN acct_records r ON r.college_id=j.college_id AND r.id=j.id AND r.state='POSTED'
 JOIN acct_lines l ON l.college_id=j.college_id AND l.journal_id=j.id
 JOIN acct_accounts a ON a.college_id=l.college_id AND a.id=l.account_id
 JOIN acct_records ar ON ar.college_id=a.college_id AND ar.id=a.id
 WHERE p.college_id=p_college AND p.id=p_period
 GROUP BY a.id,ar.code,ar.description,a.category,a.is_cash
 ORDER BY ar.code;
END$$
DELIMITER ;
