"""本地助手使用独立工作目录，共用本次安装的实时编辑器与场景技能。"""
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path
import hashlib
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import threading

ROOT = Path(__file__).resolve().parents[1]
SKILL = 'xinggou-scene'
PROBE_CLIENT = 'xinggou-connection-test'


@dataclass(frozen=True)
class Agent:
    label: str
    command: str
    config: str
    skills_id: str
    skills_dir: str = '.agents/skills'


AGENTS = {
    'codex': Agent('Codex', 'codex', '.codex/config.toml', 'codex'),
    'claude': Agent('Claude Code', 'claude', '.mcp.json', 'claude-code', '.claude/skills'),
    'kimi': Agent('Kimi Code', 'kimi', '.kimi-code/mcp.json', 'kimi-code-cli'),
    'dsh': Agent('DeepSeek Harness', 'dsh', 'xinggou-dsh.yml', 'universal'),
    'opencode': Agent('OpenCode', 'opencode', 'opencode.json', 'opencode'),
    'grok': Agent('Grok Build', 'grok', '.grok/config.toml', 'grok', '.grok/skills'),
    'kiro': Agent('Kiro CLI', 'kiro-cli', '.kiro/settings/mcp.json', 'kiro-cli', '.kiro/skills'),
    'copilot': Agent('GitHub Copilot CLI', 'copilot', 'xinggou-copilot.json', 'github-copilot'),
    'gemini': Agent('Gemini CLI', 'gemini', '.gemini/settings.json', 'gemini-cli'),
}


def find_dsh_desktop():
    if os.name != 'nt':
        return None
    import winreg
    uninstall = r'Software\Microsoft\Windows\CurrentVersion\Uninstall'
    for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        for view in (winreg.KEY_WOW64_64KEY, winreg.KEY_WOW64_32KEY):
            try:
                with winreg.OpenKey(hive, uninstall, 0, winreg.KEY_READ | view) as entries:
                    for index in range(winreg.QueryInfoKey(entries)[0]):
                        try:
                            with winreg.OpenKey(entries, winreg.EnumKey(entries, index)) as key:
                                if winreg.QueryValueEx(key, 'DisplayName')[0] != 'DeepSeek Harness':
                                    continue
                                location = Path(winreg.QueryValueEx(key, 'InstallLocation')[0])
                                cli = location / 'resources/runtime/cli/bin/dsh.cmd'
                                if location.is_absolute() and cli.is_file():
                                    return str(cli)
                        except OSError:
                            continue
            except OSError:
                continue
    return None


def discover():
    result = {}
    for key, agent in AGENTS.items():
        executable = shutil.which(agent.command)
        if executable and key == 'copilot' and 'copilot-shim' in Path(executable).parts:
            # VS Code supplies this launcher even without a usable Copilot CLI.
            try:
                code = subprocess.run([executable, '--version'], capture_output=True,
                                      timeout=5, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)).returncode
            except (OSError, subprocess.TimeoutExpired):
                code = 1
            if code:
                result[key] = (None, '仅检测到 VS Code 启动占位程序')
                continue
        if key == 'dsh' and not executable:
            executable = find_dsh_desktop()
        result[key] = (executable, '已找到' if executable else '未找到可执行文件')
    return result


def json_text(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + '\n'


def shell_display(args):
    if os.name == 'nt':
        # 复制到 PowerShell 时也应保留美元符号、引号和空格。
        return ' '.join(s if re.fullmatch(r'[\w.:/\\-]+', s) else "'" + s.replace("'", "''") + "'"
                        for s in map(str, args))
    return shlex.join(str(arg) for arg in args)


class AgentLinks:
    def __init__(self, root=ROOT, workspace=None):
        self.root = Path(root).resolve()
        key = hashlib.sha256(os.path.normcase(str(self.root)).encode()).hexdigest()[:12]
        self.workspace = Path(workspace or Path.home() / '.xinggou' / 'workspaces' / key).resolve()
        self.lock = threading.Lock()
        self.clients = {}
        self.executables = None

    def agent(self, name):
        if not isinstance(name, str) or name not in AGENTS:
            raise ValueError('未知的本地助手')
        return AGENTS[name]

    def bridge(self, name):
        return [sys.executable, '-X', 'utf8', str(self.root / 'mcp_server.py'), '--linked-agent', name]

    @cached_property
    def skill(self):
        return (self.root / 'skills' / SKILL / 'SKILL.md').read_bytes()

    def files(self, name):
        agent = self.agent(name)
        command, *args = self.bridge(name)
        entry = dict(command=command, args=args)
        if name in ('codex', 'grok'):
            cfg = '[mcp_servers.xinggou]\ncommand = '+json.dumps(command, ensure_ascii=False)+'\nargs = '+json.dumps(args, ensure_ascii=False)+'\n'
        elif name == 'opencode':
            cfg = json_text({'mcp': {'xinggou': {'type': 'local', 'command': [command, *args], 'enabled': True}}})
        elif name == 'dsh':
            # JSON is a YAML subset. A DSH overlay adds one Cordis plugin row.
            cfg = json_text([{'insert': [{'id': 'xinggou-mcp', 'name': '@deepseek-ai/dsh-mcp-client',
                                          'config': {'serverName': 'xinggou', 'transport': 'stdio', **entry}}]}])
        else:
            if name == 'copilot':
                entry.update(type='local', tools=['*'])
            cfg = json_text({'mcpServers': {'xinggou': entry}})
        return {self.workspace / agent.config: cfg.encode(),
                self.workspace / agent.skills_dir / SKILL / 'SKILL.md': self.skill}

    def configured(self, name):
        return all(p.is_file() and p.read_bytes() == data for p, data in self.files(name).items())

    def status(self, refresh=False):
        with self.lock:
            if refresh or self.executables is None:
                self.executables = discover()
            rows = []
            for name, agent in AGENTS.items():
                executable, detail = self.executables[name]
                rows.append(dict(id=name, label=agent.label, available=bool(executable), detail=detail,
                                 config=agent.config,
                                 configured=self.configured(name), lastRead=self.clients.get(name),
                                 skillCommand=shell_display(['npx', 'skills', 'add', str(self.root/'skills'/SKILL),
                                                            '--agent', agent.skills_id, '--copy', '-y'])))
            return dict(workspace=str(self.workspace), agents=rows)

    def install(self, name):
        with self.lock:
            files = self.files(name)
            for path, data in files.items():
                if path.exists() and (not path.is_file() or path.read_bytes() != data):
                    raise ValueError(f'已有同名配置或技能内容不同，保留原文件：{path}')
            created = []
            writing = None
            try:
                for path, data in files.items():
                    if not path.exists():
                        path.parent.mkdir(parents=True, exist_ok=True)
                        with path.open('xb') as handle:
                            writing = path
                            created.append(path)
                            handle.write(data)
                        writing = None
            except OSError:
                for path in created:
                    if path.is_file() and (path == writing or path.read_bytes() == files[path]):
                        path.unlink()
                raise
        return self.probe(name)

    def probe(self, name):
        messages = [
            dict(jsonrpc='2.0', id=1, method='initialize', params=dict(protocolVersion='2024-11-05',
                 capabilities={}, clientInfo=dict(name=PROBE_CLIENT, version='1'))),
            dict(jsonrpc='2.0', method='notifications/initialized'),
            dict(jsonrpc='2.0', id=2, method='tools/list'),
            dict(jsonrpc='2.0', id=3, method='tools/call', params=dict(name='scene_get', arguments={})),
        ]
        try:
            payload = ''.join(json.dumps(m, ensure_ascii=False) + '\n' for m in messages)
            proc = subprocess.run(self.bridge(name), cwd=self.workspace, input=payload,
                                  capture_output=True, encoding='utf-8', timeout=12,
                                  creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            if proc.returncode:
                raise ValueError(f'MCP 进程退出，退出码 {proc.returncode}')
            replies = {item['id']: item for item in map(json.loads, proc.stdout.splitlines())}
            init = replies[1]['result']
            names = [tool['name'] for tool in replies[2]['result']['tools']]
            result = replies[3]['result']
            if result.get('isError'):
                raise ValueError(result['content'][0]['text'])
            if init['serverInfo']['name'] != 'XingGou' or 'scene_get' not in names:
                raise ValueError('MCP 服务或工具不匹配')
            current = json.loads(result['content'][0]['text'])
            return dict(scene=current['project']['name'], revision=current['revision'], tools=len(names))
        except (OSError, subprocess.TimeoutExpired, KeyError, IndexError, ValueError) as error:
            raise ValueError('MCP 场景读回失败：'+str(error)) from error

    def record(self, name, client, state):
        self.agent(name)
        if isinstance(client, str) and client and client != PROBE_CLIENT:
            with self.lock:
                self.clients[name] = dict(client=client[:100], scene=state['project']['name'],
                                          revision=state['revision'])

    def launch(self, name):
        with self.lock:
            if not self.configured(name):
                raise ValueError('请先关联助手')
            if self.executables is None:
                self.executables = discover()
            exe, detail = self.executables[name]
        if not exe:
            raise ValueError(detail)
        args = [exe]
        if name == 'dsh':
            args += ['web', '--patch', AGENTS[name].config, '--port', '0']
        elif name == 'copilot':
            args += ['--additional-mcp-config', '@'+AGENTS[name].config]
        elif name == 'kiro':
            args.append('chat')
        elif name == 'codex':
            # Apply the same server for this session even before project preferences load.
            cmd, *argv = self.bridge(name)
            args += ['-c', 'mcp_servers.xinggou.command='+json.dumps(cmd,ensure_ascii=False),
                     '-c', 'mcp_servers.xinggou.args='+json.dumps(argv,ensure_ascii=False)]
        if os.name == 'nt':
            flags = subprocess.CREATE_NEW_CONSOLE
        else:
            terminal = shutil.which('x-terminal-emulator') or shutil.which('xterm')
            if not terminal:
                raise ValueError('请在关联目录的终端运行：'+shell_display(args))
            args = [terminal, '-e', *args]
            flags = 0
        env = os.environ.copy()
        if name == 'opencode':
            project_config = self.workspace / AGENTS[name].config
            if env.get('OPENCODE_CONFIG'):
                overlay = json.loads(env.get('OPENCODE_CONFIG_CONTENT') or '{}')
                overlay.setdefault('mcp', {}).update(json.loads(project_config.read_bytes())['mcp'])
                env['OPENCODE_CONFIG_CONTENT'] = json.dumps(overlay, ensure_ascii=False)
            else:
                env['OPENCODE_CONFIG'] = str(project_config)
        subprocess.Popen(args, cwd=self.workspace, env=env, creationflags=flags)
        return dict(started=True)
