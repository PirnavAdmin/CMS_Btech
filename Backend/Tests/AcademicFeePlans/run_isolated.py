"""Exercise the real academic plan and admission transactions in a private Windows MySQL instance."""
from pathlib import Path
import subprocess as sp, os, tempfile, uuid, time
here=Path(__file__).resolve().parent
mysql=Path(os.environ.get("MYSQL_BIN",r"C:\Program Files\MySQL\MySQL Server 8.0\bin"))
output=here / "bin" / "isolated"
sp.run(["dotnet","build","-p:NuGetAudit=false","-p:UseAppHost=false",
        f"-p:OutputPath={output}","--verbosity","quiet"],cwd=here,check=True)
folder=tempfile.TemporaryDirectory(prefix='acct-plan-')
with folder as root:
    data=Path(root)/'data'
    pipe='cms_test_'+uuid.uuid4().hex
    base=[mysql/'mysqld.exe','--no-defaults','--console',f'--datadir={data}','--skip-networking','--mysqlx=OFF','--skip-log-bin']
    sp.run(base+['--initialize-insecure'],check=True,cwd=root)
    with sp.Popen(base+['--no-monitor','--named-pipe',f'--socket={pipe}'],cwd=root) as server:
        opts=['--no-defaults','--protocol=PIPE',f'--socket={pipe}','-uroot']
        cli=[mysql/'mysql.exe',*opts,'-BN']
        try:
            for _ in range(45):
                check=sp.run(cli+['-e','select @@datadir'],capture_output=True)
                if check.returncode==0: break
                time.sleep(1)
            if check.returncode or Path(check.stdout.decode().strip()).resolve()!=data.resolve(): raise RuntimeError("Unexpected server")
            sp.run(cli+['-e','CREATE DATABASE academic_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'],check=True)
            with (here.parents[1]/"Database/Templates/cms_btech_clean_template.sql").open('rb') as template:
                sp.run(cli+['academic_test'],stdin=template,check=True,timeout=360)
            env=dict(os.environ,CMS_FEE_TEST_CONNECTION=f"Server=.;ConnectionProtocol=NamedPipe;PipeName={pipe};User ID=root;SslMode=None;Database=academic_test",CMS_AUDIT_BASE_URL="",CMS_AUDIT_SUPER_TOKEN="")
            sp.run(['dotnet',output/'AcademicFeePlans.Tests.dll'],env=env,cwd=here,check=True,timeout=150)
        finally:
            if server.poll() is None: sp.run([mysql/'mysqladmin.exe',*opts,'shutdown'],cwd=root,check=True)
