class PomodoroApp {
  constructor() {
    this.timer = null;
    this.timeLeft = 25 * 60;
    this.currentTime = 25 * 60;
    this.isRunning = false;
    this.currentMode = 'work';
    this.totalPomodoros = 0;
    this.sessionPomodoros = 0;
    this.currentTask = null;
    this.data = { tasks: [], completedPomodoros: [], settings: {} };

    this.durations = {
      work: 25 * 60,
      break: 5 * 60,
      longBreak: 15 * 60
    };

    this.init();
  }

  async init() {
    await this.loadData();
    this.setupEventListeners();
    this.setupAudio();
    this.renderTasks();
    this.updateStats();
    this.renderWeeklyChart();
    this.renderHistory();
    this.applyTheme();
  }

  async loadData() {
    try {
      this.data = await window.electronAPI.getData();
      this.durations.work = (this.data.settings.workDuration || 25) * 60;
      this.durations.break = (this.data.settings.breakDuration || 5) * 60;
      this.durations.longBreak = (this.data.settings.longBreakDuration || 15) * 60;
      this.timeLeft = this.durations.work;
      this.currentTime = this.timeLeft;
      this.totalPomodoros = this.data.completedPomodoros.length;
    } catch (error) {
      console.error('Failed to load data:', error);
    }
  }

  async saveData() {
    try {
      await window.electronAPI.saveData(this.data);
    } catch (error) {
      console.error('Failed to save data:', error);
    }
  }

  setupAudio() {
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }

  playNotificationSound() {
    const oscillator = this.audioContext.createOscillator();
    const gainNode = this.audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(this.audioContext.destination);

    oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
    oscillator.frequency.setValueAtTime(600, this.audioContext.currentTime + 0.1);
    oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime + 0.2);

    gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.5);

    oscillator.start(this.audioContext.currentTime);
    oscillator.stop(this.audioContext.currentTime + 0.5);
  }

  setupEventListeners() {
    document.getElementById('startBtn').addEventListener('click', () => this.startTimer());
    document.getElementById('pauseBtn').addEventListener('click', () => this.pauseTimer());
    document.getElementById('resetBtn').addEventListener('click', () => this.resetTimer());
    document.getElementById('addTaskBtn').addEventListener('click', () => this.addTask());
    document.getElementById('taskInput').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.addTask();
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => this.switchMode(btn.dataset.mode));
    });

    document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());

    document.getElementById('settingsBtn').addEventListener('click', () => this.openSettings());
    document.querySelector('.close-modal').addEventListener('click', () => this.closeSettings());
    document.querySelector('.cancel-settings').addEventListener('click', () => this.closeSettings());
    document.querySelector('.save-settings').addEventListener('click', () => this.saveSettings());

    document.getElementById('settingsModal').addEventListener('click', (e) => {
      if (e.target.id === 'settingsModal') this.closeSettings();
    });

    this.setupDragToTop();
  }

  setupDragToTop() {
    const header = document.querySelector('.header');
    let isDragging = false;
    let startY = 0;

    header.addEventListener('mousedown', (e) => {
      isDragging = true;
      startY = e.clientY;
      header.style.cursor = 'grabbing';
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      window.scrollTo(0, 0);
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
      header.style.cursor = 'default';
    });
  }

  startTimer() {
    if (this.isRunning) return;

    this.isRunning = true;
    this.updateTimerButtons();

    this.timer = setInterval(() => {
      this.timeLeft--;
      this.updateTimerDisplay();

      if (this.timeLeft <= 0) {
        this.timerComplete();
      }
    }, 1000);
  }

  pauseTimer() {
    this.isRunning = false;
    clearInterval(this.timer);
    this.updateTimerButtons();
  }

  resetTimer() {
    this.pauseTimer();
    this.timeLeft = this.durations[this.currentMode];
    this.updateTimerDisplay();
  }

  timerComplete() {
    this.pauseTimer();
    this.playNotificationSound();

    if (this.currentMode === 'work') {
      this.sessionPomodoros++;
      this.totalPomodoros++;
      document.getElementById('completedCount').textContent = this.totalPomodoros;

      this.recordPomodoro();
      window.electronAPI.showNotification({
        title: '番茄完成！',
        body: `专注 ${this.data.settings.workDuration || 25} 分钟已完成`
      });

      if (this.sessionPomodoros % 4 === 0) {
        this.switchMode('longBreak');
      } else {
        this.switchMode('break');
      }
    } else {
      window.electronAPI.showNotification({
        title: '休息结束',
        body: '准备好开始新的专注了吗？'
      });
      this.switchMode('work');
    }

    if (this.data.settings.autoStartBreak && this.currentMode !== 'work') {
      setTimeout(() => this.startTimer(), 1000);
    }
    if (this.data.settings.autoStartWork && this.currentMode === 'work') {
      setTimeout(() => this.startTimer(), 1000);
    }
  }

  recordPomodoro() {
    const record = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      duration: this.data.settings.workDuration || 25,
      task: this.currentTask
    };
    this.data.completedPomodoros.push(record);
    this.saveData();
    this.updateStats();
    this.renderWeeklyChart();
    this.renderHistory();
  }

  switchMode(mode) {
    this.currentMode = mode;
    this.timeLeft = this.durations[mode];
    this.pauseTimer();
    this.updateTimerDisplay();
    this.updateModeTabs();
    this.updateModeLabel();
  }

  updateTimerDisplay() {
    const minutes = Math.floor(this.timeLeft / 60);
    const seconds = this.timeLeft % 60;
    document.getElementById('timerTime').textContent =
      `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    document.title = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} - 番茄钟`;
  }

  updateTimerButtons() {
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');

    if (this.isRunning) {
      startBtn.style.display = 'none';
      pauseBtn.style.display = 'block';
    } else {
      startBtn.style.display = 'block';
      pauseBtn.style.display = 'none';
    }
  }

  updateModeTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === this.currentMode);
    });
  }

  updateModeLabel() {
    const labels = {
      work: '专注模式',
      break: '短休息',
      longBreak: '长休息'
    };
    document.getElementById('modeLabel').textContent = labels[this.currentMode];
  }

  addTask() {
    const input = document.getElementById('taskInput');
    const text = input.value.trim();

    if (!text) return;

    const task = {
      id: Date.now(),
      text: text,
      completed: false
    };

    this.data.tasks.push(task);
    this.saveData();
    this.renderTasks();
    input.value = '';
  }

  toggleTask(id) {
    const task = this.data.tasks.find(t => t.id === id);
    if (task) {
      task.completed = !task.completed;
      this.saveData();
      this.renderTasks();
    }
  }

  deleteTask(id) {
    this.data.tasks = this.data.tasks.filter(t => t.id !== id);
    this.saveData();
    this.renderTasks();
  }

  selectTask(id) {
    const task = this.data.tasks.find(t => t.id === id);
    if (task && !task.completed) {
      this.currentTask = task.text;
      document.querySelectorAll('.task-item').forEach(el => {
        el.style.borderLeft = el.dataset.id == id ? '4px solid var(--primary-color)' : 'none';
      });
    }
  }

  renderTasks() {
    const list = document.getElementById('taskList');
    list.innerHTML = '';

    this.data.tasks.forEach(task => {
      const li = document.createElement('li');
      li.className = `task-item ${task.completed ? 'completed' : ''}`;
      li.dataset.id = task.id;
      li.innerHTML = `
        <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''}>
        <span class="task-text">${this.escapeHtml(task.text)}</span>
        <button class="task-delete">🗑️</button>
      `;

      li.querySelector('.task-checkbox').addEventListener('change', () => this.toggleTask(task.id));
      li.querySelector('.task-delete').addEventListener('click', () => this.deleteTask(task.id));
      li.addEventListener('click', (e) => {
        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
          this.selectTask(task.id);
        }
      });

      list.appendChild(li);
    });
  }

  updateStats() {
    const today = new Date().toDateString();
    const todayRecords = this.data.completedPomodoros.filter(r =>
      new Date(r.timestamp).toDateString() === today
    );

    const todayPomodoros = todayRecords.length;
    const todayMinutes = todayRecords.reduce((sum, r) => sum + r.duration, 0);
    const todayTasks = todayRecords.filter(r => r.task).length;

    document.getElementById('todayPomodoros').textContent = todayPomodoros;
    document.getElementById('todayTime').textContent = todayMinutes;
    document.getElementById('todayTasks').textContent = todayTasks;
  }

  renderWeeklyChart() {
    const chart = document.getElementById('weeklyChart');
    chart.innerHTML = '';

    const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const today = new Date();
    const weekData = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toDateString();
      const count = this.data.completedPomodoros.filter(r =>
        new Date(r.timestamp).toDateString() === dateStr
      ).length;
      weekData.push({ day: days[date.getDay()], count, date: dateStr });
    }

    const maxCount = Math.max(...weekData.map(d => d.count), 1);

    weekData.forEach(data => {
      const bar = document.createElement('div');
      bar.className = 'chart-bar';
      const height = (data.count / maxCount) * 80;
      bar.innerHTML = `
        <div class="chart-bar-value">${data.count}</div>
        <div class="chart-bar-bar" style="height: ${height}px; background-color: ${data.count > 0 ? 'var(--primary-color)' : 'var(--border-color)'}"></div>
        <div class="chart-bar-label">${data.day}</div>
      `;
      chart.appendChild(bar);
    });
  }

  renderHistory() {
    const list = document.getElementById('historyList');
    const recent = this.data.completedPomodoros.slice(-10).reverse();

    if (recent.length === 0) {
      list.innerHTML = '<div class="history-empty">还没有完成记录，开始你的第一个番茄吧！</div>';
      return;
    }

    list.innerHTML = '';
    recent.forEach(record => {
      const date = new Date(record.timestamp);
      const item = document.createElement('div');
      item.className = 'history-item';
      item.innerHTML = `
        <div>
          <div class="history-task">${record.task ? this.escapeHtml(record.task) : '自由专注'}</div>
          <div class="history-time">${date.toLocaleDateString('zh-CN')} ${date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</div>
        </div>
        <div style="color: var(--primary-color); font-weight: 600;">${record.duration}分钟</div>
      `;
      list.appendChild(item);
    });
  }

  async openSettings() {
    try {
      const settings = await window.electronAPI.getSettings();
      document.getElementById('workDuration').value = settings.workDuration || 25;
      document.getElementById('breakDuration').value = settings.breakDuration || 5;
      document.getElementById('longBreakDuration').value = settings.longBreakDuration || 15;
      document.getElementById('autoStartBreak').checked = settings.autoStartBreak || false;
      document.getElementById('autoStartWork').checked = settings.autoStartWork || false;
      document.getElementById('settingsModal').classList.add('active');
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  }

  closeSettings() {
    document.getElementById('settingsModal').classList.remove('active');
  }

  async saveSettings() {
    const settings = {
      workDuration: parseInt(document.getElementById('workDuration').value) || 25,
      breakDuration: parseInt(document.getElementById('breakDuration').value) || 5,
      longBreakDuration: parseInt(document.getElementById('longBreakDuration').value) || 15,
      autoStartBreak: document.getElementById('autoStartBreak').checked,
      autoStartWork: document.getElementById('autoStartWork').checked,
      theme: this.data.settings.theme || 'light'
    };

    try {
      await window.electronAPI.saveSettings(settings);
      this.data.settings = settings;
      this.durations.work = settings.workDuration * 60;
      this.durations.break = settings.breakDuration * 60;
      this.durations.longBreak = settings.longBreakDuration * 60;

      if (!this.isRunning) {
        this.timeLeft = this.durations[this.currentMode];
        this.updateTimerDisplay();
      }

      this.closeSettings();
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }

  toggleTheme() {
    const currentTheme = this.data.settings.theme || 'light';
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    this.data.settings.theme = newTheme;
    this.saveData();
    this.applyTheme();
  }

  applyTheme() {
    const theme = this.data.settings.theme || 'light';
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('.theme-icon').textContent = theme === 'light' ? '🌙' : '☀️';
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new PomodoroApp();
});
