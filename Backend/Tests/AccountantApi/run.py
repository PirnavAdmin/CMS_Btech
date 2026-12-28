"""Windows: python Backend/Tests/AccountantApi/run.py (MySQL 8 and .NET 8)."""
import os
from pathlib import Path
import subprocess as sp
import tempfile
import uuid

here = Path(__file__).resolve().parent
mysql = Path(os.environ.get("MYSQL_BIN", r"C:\Program Files\MySQL\MySQL Server 8.0\bin"))
output = here / "bin" / "isolated"
sp.run(["dotnet", "build", "-p:NuGetAudit=false", "-p:UseAppHost=false",
        f"-p:OutputPath={output}", "--verbosity", "quiet"], cwd=here, check=True)
with tempfile.TemporaryDirectory(prefix="accountant-api-") as folder:
    data = Path(folder) / "data"
    pipe = "cms_test_" + uuid.uuid4().hex
    base = [mysql / "mysqld.exe", "--no-defaults", "--console", f"--datadir={data}",
            "--skip-networking", "--mysqlx=OFF", "--skip-log-bin"]
    sp.run(base + ["--initialize-insecure"], check=True, cwd=folder)
    with sp.Popen(base + ["--no-monitor", "--named-pipe", f"--socket={pipe}"], cwd=folder) as server:
        try:
            sp.run(["dotnet", output / "AccountantApi.dll", pipe, str(data)],
                   cwd=here, check=True, timeout=2200 if os.environ.get("CMS_BROWSER_TEST") == "1" else 300)
        finally:
            if server.poll() is None:
                sp.run([mysql / "mysqladmin.exe", "--no-defaults", "--protocol=PIPE",
                        f"--socket={pipe}", "-uroot", "shutdown"], cwd=folder)
                if server.poll() is None:
                    server.terminate()
