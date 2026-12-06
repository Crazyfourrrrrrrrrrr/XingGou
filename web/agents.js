export function setupAgentLinks(api, saveScene) {
  const element = id => document.getElementById(id);
  const dialog = element('agents-dialog');
  const choice = element('agent-choice');
  const link = element('agent-link');
  const open = element('agent-open');
  const feedback = element('agent-result');
  const results = new Map();
  let agents = [];
  let selected = '';
  let busy = false;
  let sequence = 0;
  let timer;

  function updateChoices() {
    for (const [index, agent] of agents.entries()) {
      let input = choice.querySelector('input[value="' + agent.id + '"]');
      if (!input) {
        const row = element('agent-row-template').content.firstElementChild.cloneNode(true);
        input = row.querySelector('input');
        input.value = agent.id;
        input.setAttribute('aria-label', agent.label);
        input.setAttribute('aria-describedby', 'agent-status-' + agent.id);
        row.querySelector('img').src = '/agent-icons/' + agent.id + '.svg';
        row.querySelector('.agent-label').textContent = agent.label;
        row.querySelector('.agent-status').id = 'agent-status-' + agent.id;
        choice.append(row);
      }
      input.checked = agent.id === selected;
      const row = input.parentElement;
      if (choice.children[index] !== row) choice.insertBefore(row, choice.children[index] || null);
      row.dataset.available = agent.available;
      const status = !agent.available ? '未检测到' : agent.configured ? '已关联' : '可关联';
      const badge = row.querySelector('.agent-status');
      if (badge.textContent !== status) badge.textContent = status;
    }
  }

  function render() {
    const agent = agents.find(item => item.id === selected);
    element('agent-picker').disabled = busy || !agent;
    element('agent-name').textContent = agent?.label || '接入设置';
    link.disabled = busy || !agent?.available;
    open.disabled = link.disabled || !agent.configured;
    link.textContent = agent?.configured ? '重新测试' : '关联并测试';
    element('agent-copy').disabled = !agent;
    element('agent-state').textContent = agent ? [agent.detail, agent.configured ? '已配置 MCP 和技能' : '尚未关联'].join(' · ') : '';
    element('agent-command').textContent = agent?.skillCommand || '';
    element('agent-config').textContent = agent ? 'MCP 配置文件 · ' + agent.config : '';
    feedback.textContent = results.get(selected) || '';
    const read = agent?.lastRead;
    element('agent-receipt').textContent = read
      ? `最近客户端读回 · ${read.client} · 《${read.scene}》 · 版本 ${read.revision}`
      : (agent?.configured ? '等待助手调用 scene_get。可以问它「请读取当前星构场景，告诉我工程名和版本」。' : '');
  }

  async function refresh(scan = false) {
    const request = ++sequence;
    const data = await api('/api/agents' + (scan ? '?refresh=1' : ''));
    if (!dialog.open || request !== sequence) return;
    agents = data.agents.sort((a, b) => Number(b.available) - Number(a.available));
    if (!agents.some(a => a.id === selected)) selected = agents[0]?.id || '';
    updateChoices();
    element('agent-workspace').textContent = data.workspace;
    render();
  }

  async function showAgents() {
    dialog.showModal();
    feedback.textContent = '正在检测本机助手…';
    try {
      await refresh(true);
      if (dialog.open && !timer) timer = setInterval(() => {
        if (!busy) refresh().catch(e => { feedback.textContent = e.message; });
      }, 3000);
    } catch (e) { feedback.textContent = e.message; }
  }
  element('local-agents').onclick = showAgents;
  element('mcp-help').onclick = showAgents;
  dialog.addEventListener('close', () => { clearInterval(timer); timer = null; sequence++; });
  choice.onchange = event => {
    selected = event.target.value;
    render();
  };
  async function act(start) {
    const agent = agents.find(item => item.id === selected);
    if (!agent || busy) return;
    busy = true;
    sequence++;
    results.set(agent.id, start ? '正在打开助手…' : '正在通过 MCP 读取场景…');
    render();
    try {
      await saveScene();
      const action = start ? 'open' : 'link';
      const r = await api('/api/agents/' + action, {agent: agent.id});
      results.set(agent.id, start ? '已请求启动助手。首次连接时，请在助手内确认工作目录和 MCP 权限。' : `MCP 自检通过 · 《${r.scene}》 · 版本 ${r.revision} · ${r.tools} 个工具`);
    } catch (e) { results.set(agent.id, e.message); }
    finally {
      busy = false;
      try { await refresh(); } catch (e) { results.set(agent.id, e.message); }
      render();
    }
  }
  link.onclick = () => act(false);
  open.onclick = () => act(true);
  element('agent-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(element('agent-command').textContent);
      results.set(selected, '已复制安装命令。');
    } catch { results.set(selected, '请选中并复制上方命令。'); }
    render();
  };
}
