"""验证关联目标、配置保全、MCP 读回和客户端回执。"""
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import server
from core.agent_links import AGENTS, AgentLinks, ROOT
from package_source import allowed


class AgentLinkTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.install = Path(tmp.name) / '带空格的 星构'
        self.work = Path(tmp.name) / '助手'
        self.links = AgentLinks(self.install, self.work)
        shutil.copytree(ROOT / 'skills', self.install / 'skills')

    def test_configuration_files(self):
        for name, agent in AGENTS.items():
            with self.subTest(name=name):
                files = self.links.files(name)
                skill = self.work / agent.skills_dir / 'xinggou-scene/SKILL.md'
                self.assertEqual(files[skill], (ROOT / 'skills/xinggou-scene/SKILL.md').read_bytes())
                config = files[self.work / agent.config].decode()
                if agent.config.endswith('.toml'):
                    values = dict(line.split(' = ', 1) for line in config.splitlines()[1:])
                    command = [json.loads(values['command']), *json.loads(values['args'])]
                elif name == 'opencode':
                    command = json.loads(config)['mcp']['xinggou']['command']
                else:
                    if name == 'dsh':
                        entry = json.loads(config)[0]['insert'][0]['config']
                        self.assertEqual(entry['serverName'], 'xinggou')
                    else:
                        entry = json.loads(config)['mcpServers']['xinggou']
                    command = [entry['command'], *entry['args']]
                self.assertEqual(command, self.links.bridge(name))
                icon = Path(f'web/agent-icons/{name}.svg')
                self.assertTrue((ROOT / icon).is_file() and allowed(icon))
        self.assertTrue(allowed(Path('licenses/lobe-icons-LICENSE')))
        self.assertTrue(allowed(Path('skills/xinggou-scene/SKILL.md')))
        self.assertFalse(allowed(Path('skills/xinggou-scene/config.local.json')))

    def test_conflict_leaves_prior_files_alone(self):
        paths = list(self.links.files('claude'))
        paths[1].parent.mkdir(parents=True)
        paths[1].write_bytes(b'my skill')
        with self.assertRaisesRegex(ValueError, '保留原文件'):
            self.links.install('claude')
        self.assertEqual(paths[1].read_bytes(), b'my skill')
        self.assertFalse(paths[0].exists())

    def test_probe_reads_this_install_and_tracks_real_clients_separately(self):
        shutil.copy2(ROOT / 'mcp_server.py', self.install)
        shutil.copytree(ROOT / 'core', self.install / 'core', ignore=shutil.ignore_patterns('__pycache__'))
        store = Mock()
        store.get.return_value = dict(project=dict(name='初始场景'), revision=8)
        with patch.object(server, 'ROOT', self.install), ThreadingHTTPServer(('127.0.0.1', 0), server.Handler) as httpd:
            httpd.app = SimpleNamespace(agents=self.links, store=store)
            worker = threading.Thread(target=httpd.serve_forever, daemon=True)
            worker.start()
            try:
                runtime = self.install / '.runtime/server.json'
                runtime.parent.mkdir()
                runtime.write_text(json.dumps(dict(url=f'http://127.0.0.1:{httpd.server_port}')), encoding='utf8')
                with patch.dict(os.environ, XINGGOU_URL='http://127.0.0.1:1'):
                    self.assertEqual(self.links.install('codex')['scene'], '初始场景')
                    store.get.return_value = dict(project=dict(name='换图'), revision=9)
                    self.assertEqual(self.links.install('codex')['revision'], 9)
                self.assertFalse(self.links.clients)
                self.links.record('codex', 'native-client', store.get())
                self.assertEqual(self.links.clients['codex']['scene'], '换图')
                with patch.object(server, 'ROOT', ROOT), self.assertRaisesRegex(ValueError, '不一致'):
                    self.links.probe('codex')
            finally:
                httpd.shutdown()
                worker.join(2)

    def test_partial_skill_write_can_be_retried(self):
        native_open = Path.open

        class PartialWrite:
            def __init__(self, handle):
                self.handle = handle

            def __enter__(self):
                return self

            def write(self, data):
                self.handle.write(data[:4])
                raise OSError('写入中断')

            def __exit__(self, *args):
                self.handle.close()

        def open_file(path, mode='r', *args, **kwargs):
            handle = native_open(path, mode, *args, **kwargs)
            return PartialWrite(handle) if mode == 'xb' and path.name == 'SKILL.md' else handle

        with patch.object(Path, 'open', open_file), self.assertRaisesRegex(OSError, '写入中断'):
            self.links.install('claude')
        self.assertFalse(any(p.exists() for p in self.links.files('claude')))
        with patch.object(self.links, 'probe'):
            self.links.install('claude')
        self.assertTrue(all(p.read_bytes() == b for p, b in self.links.files('claude').items()))

    def test_launch_opencode_passes_its_project_config(self):
        self.links.executables = {'opencode': ('opencode', '已找到')}
        with patch.object(self.links, 'probe'):
            self.links.install('opencode')
        with patch('subprocess.Popen') as start, patch('shutil.which', return_value='xterm'):
            with patch.dict(os.environ, OPENCODE_CONFIG=''):
                self.links.launch('opencode')
                self.assertEqual(start.call_args.kwargs['env']['OPENCODE_CONFIG'], str(self.work / 'opencode.json'))
                self.assertEqual(start.call_args.kwargs['cwd'], self.work)
            with patch.dict(os.environ, OPENCODE_CONFIG='personal.json', OPENCODE_CONFIG_CONTENT='{"mcp":{"other":{}}}'):
                self.links.launch('opencode')
                env = start.call_args.kwargs['env']
                self.assertEqual(env['OPENCODE_CONFIG'], 'personal.json')
                self.assertEqual(set(json.loads(env['OPENCODE_CONFIG_CONTENT'])['mcp']), {'other', 'xinggou'})
