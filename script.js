// ============================================
// CYBER TASK NEXUS - MAIN SCRIPT
// ============================================

// ============================================
// DATA MANAGEMENT
// ============================================

class TaskManager {
    constructor() {
        this.habits = this.loadFromStorage('habits') || [];
        this.tasks = this.loadFromStorage('tasks') || [];
        this.work = this.loadFromStorage('work') || [];
        this.reminders = this.loadFromStorage('reminders') || [];
        this.completedDates = this.loadFromStorage('completedDates') || {};
        this.streak = this.loadFromStorage('streak') || 0;
        this.lastCompletionDate = this.loadFromStorage('lastCompletionDate') || null;
    }

    loadFromStorage(key) {
        try {
            return JSON.parse(localStorage.getItem(key));
        } catch (e) {
            console.error(`Error loading ${key} from storage:`, e);
            return null;
        }
    }

    saveToStorage(key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));
        } catch (e) {
            console.error(`Error saving ${key} to storage:`, e);
        }
    }

    addItem(category, item) {
        item.id = Date.now();
        item.completed = false;
        item.createdDate = new Date().toISOString();
        item.completionDates = [];

        if (category === 'habits') {
            this.habits.push(item);
            this.saveToStorage('habits', this.habits);
        } else if (category === 'tasks') {
            this.tasks.push(item);
            this.saveToStorage('tasks', this.tasks);
        } else if (category === 'work') {
            this.work.push(item);
            this.saveToStorage('work', this.work);
        }

        if (item.reminder) {
            this.addReminder(item.id, category, item);
        }

        return item;
    }

    updateItem(category, id, updatedData) {
        const collection = this[category];
        const itemIndex = collection.findIndex(item => item.id === id);
        if (itemIndex !== -1) {
            collection[itemIndex] = { ...collection[itemIndex], ...updatedData };
            this.saveToStorage(category, collection);
            return true;
        }
        return false;
    }

    deleteItem(category, id) {
        const collection = this[category];
        const itemIndex = collection.findIndex(item => item.id === id);
        if (itemIndex !== -1) {
            collection.splice(itemIndex, 1);
            this.saveToStorage(category, collection);
            
            // Remove reminders associated with this item
            this.reminders = this.reminders.filter(r => r.itemId !== id);
            this.saveToStorage('reminders', this.reminders);
            return true;
        }
        return false;
    }

    completeItem(category, id) {
        const item = this.getItem(category, id);
        if (item) {
            const today = new Date().toDateString();
            
            if (!item.completed) {
                item.completed = true;
                item.completionDates.push(today);
                this.updateItem(category, id, item);
                this.updateStreak();
                this.recordCompletion(today);
            }
            return true;
        }
        return false;
    }

    incompleteItem(category, id) {
        const item = this.getItem(category, id);
        if (item) {
            item.completed = false;
            const today = new Date().toDateString();
            item.completionDates = item.completionDates.filter(d => d !== today);
            this.updateItem(category, id, item);
            return true;
        }
        return false;
    }

    getItem(category, id) {
        const collection = this[category];
        return collection.find(item => item.id === id);
    }

    addReminder(itemId, category, item) {
        const reminder = {
            id: Date.now(),
            itemId: itemId,
            category: category,
            name: item.name,
            time: item.reminderTime,
            frequency: item.reminderFrequency,
            active: true,
            lastTriggered: null
        };
        this.reminders.push(reminder);
        this.saveToStorage('reminders', this.reminders);
    }

    updateStreak() {
        const today = new Date().toDateString();
        const yesterday = new Date(Date.now() - 86400000).toDateString();

        if (this.lastCompletionDate !== today) {
            if (this.lastCompletionDate === yesterday) {
                this.streak += 1;
            } else if (this.lastCompletionDate !== today) {
                this.streak = 1;
            }
            this.lastCompletionDate = today;
            this.saveToStorage('streak', this.streak);
            this.saveToStorage('lastCompletionDate', this.lastCompletionDate);
        }
    }

    recordCompletion(date) {
        if (!this.completedDates[date]) {
            this.completedDates[date] = 0;
        }
        this.completedDates[date] += 1;
        this.saveToStorage('completedDates', this.completedDates);
    }

    getCompletedToday() {
        const today = new Date().toDateString();
        return (this.completedDates[today] || 0);
    }

    getTotalCompleted() {
        const allItems = [...this.habits, ...this.tasks, ...this.work];
        return allItems.filter(item => item.completed).length;
    }

    getTotalItems() {
        return this.habits.length + this.tasks.length + this.work.length;
    }

    getProgressPercentage(category) {
        const collection = this[category];
        if (collection.length === 0) return 0;
        const completed = collection.filter(item => item.completed).length;
        return Math.round((completed / collection.length) * 100);
    }

    getAllReminders() {
        return this.reminders.filter(r => r.active);
    }

    getUpcomingReminders() {
        const now = new Date();
        const currentHour = now.getHours().toString().padStart(2, '0');
        const currentMinute = now.getMinutes().toString().padStart(2, '0');
        const currentTime = `${currentHour}:${currentMinute}`;

        return this.reminders
            .filter(r => r.active && r.time >= currentTime)
            .sort((a, b) => a.time.localeCompare(b.time))
            .slice(0, 5);
    }
}

// ============================================
// UI MANAGER
// ============================================

class UIManager {
    constructor(taskManager) {
        this.tm = taskManager;
        this.currentModal = null;
        this.currentEditingId = null;
        this.currentEditingCategory = null;
    }

    init() {
        this.setupEventListeners();
        this.renderAllTabs();
        this.startClock();
        this.startReminderChecker();
        this.updateDashboard();
    }

    setupEventListeners() {
        // Tab navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchTab(e.target.dataset.tab));
        });

        // Add buttons
        document.getElementById('addHabitBtn').addEventListener('click', () => this.openModal('habits'));
        document.getElementById('addTaskBtn').addEventListener('click', () => this.openModal('tasks'));
        document.getElementById('addWorkBtn').addEventListener('click', () => this.openModal('work'));

        // Modal
        document.getElementById('modalClose').addEventListener('click', () => this.closeModal());
        document.getElementById('modalCancel').addEventListener('click', () => this.closeModal());
        document.getElementById('itemForm').addEventListener('submit', (e) => this.handleFormSubmit(e));

        // Reminder checkbox toggle
        document.getElementById('itemReminder').addEventListener('change', (e) => {
            document.getElementById('reminderSetup').style.display = e.target.checked ? 'flex' : 'none';
        });

        // Close modal on outside click
        document.getElementById('itemModal').addEventListener('click', (e) => {
            if (e.target.id === 'itemModal') this.closeModal();
        });

        // Reminder Modal
        document.getElementById('reminderModalClose').addEventListener('click', () => this.closeReminderModal());
        document.getElementById('reminderModalCancel').addEventListener('click', () => this.closeReminderModal());
        document.getElementById('reminderForm').addEventListener('submit', (e) => this.handleReminderSubmit(e));
        document.getElementById('reminderModal').addEventListener('click', (e) => {
            if (e.target.id === 'reminderModal') this.closeReminderModal();
        });
    }

    switchTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabName);
        });

        // Update tab content
        document.querySelectorAll('.tab-content').forEach(tab => {
            tab.classList.remove('active');
        });
        document.getElementById(tabName).classList.add('active');

        // Update analytics if needed
        if (tabName === 'analytics') {
            this.updateAnalytics();
        }
    }

    renderAllTabs() {
        this.renderItems('habits', this.tm.habits);
        this.renderItems('tasks', this.tm.tasks);
        this.renderItems('work', this.tm.work);
    }

    renderItems(category, items) {
        const container = document.getElementById(
            category === 'habits' ? 'habitsList' : category === 'tasks' ? 'tasksList' : 'workList'
        );

        if (items.length === 0) {
            container.innerHTML = `<div class="empty-state">No ${category} added yet. Click the ADD button to get started!</div>`;
            return;
        }

        container.innerHTML = items.map(item => this.createItemCard(category, item)).join('');
        this.attachItemEventListeners(category);
    }

    createItemCard(category, item) {
        const priorityBadge = item.priority ? `<div class="priority-badge ${item.priority}">${item.priority.toUpperCase()}</div>` : '';
        const completionDays = item.completionDates ? item.completionDates.length : 0;
        const streakDisplay = completionDays > 0 ? `<div class="item-streak">🔥 ${completionDays}</div>` : '';
        const reminderBadge = item.reminder ? `<span class="reminder-badge">⏰ ${item.reminderTime}</span>` : '';

        return `
            <div class="item-card ${item.completed ? 'completed' : ''}" data-id="${item.id}">
                <div class="item-header">
                    <div class="item-title">${this.escapeHtml(item.name)}</div>
                    ${priorityBadge}
                </div>
                ${item.description ? `<div class="item-description">${this.escapeHtml(item.description)}</div>` : ''}
                <div class="item-meta">
                    ${streakDisplay}
                    ${reminderBadge}
                </div>
                <div class="item-actions">
                    <button class="btn-action btn-complete" data-action="complete" title="${item.completed ? 'Mark Incomplete' : 'Mark Complete'}">
                        ${item.completed ? '✓ DONE' : '○ COMPLETE'}
                    </button>
                    <button class="btn-action btn-reminder" data-action="reminder" title="Set Reminder">🔔</button>
                    <button class="btn-action btn-edit" data-action="edit" title="Edit">EDIT</button>
                    <button class="btn-action btn-delete" data-action="delete" title="Delete">✕ DELETE</button>
                </div>
            </div>
        `;
    }

    attachItemEventListeners(category) {
        document.querySelectorAll(`#${category === 'habits' ? 'habitsList' : category === 'tasks' ? 'tasksList' : 'workList'} .item-card`).forEach(card => {
            const id = parseInt(card.dataset.id);
            card.querySelector('.btn-complete').addEventListener('click', () => this.toggleComplete(category, id));
            card.querySelector('.btn-reminder').addEventListener('click', () => this.openReminderModal(category, id));
            card.querySelector('.btn-edit').addEventListener('click', () => this.openModal(category, id));
            card.querySelector('.btn-delete').addEventListener('click', () => this.deleteItem(category, id));
        });
    }

    openModal(category, id = null) {
        this.currentEditingCategory = category;
        this.currentEditingId = id;

        const modal = document.getElementById('itemModal');
        const form = document.getElementById('itemForm');
        const modalTitle = document.getElementById('modalTitle');

        // Reset form
        form.reset();
        document.getElementById('reminderSetup').style.display = 'none';
        document.getElementById('itemReminder').checked = false;

        if (id) {
            const item = this.tm.getItem(category, id);
            modalTitle.textContent = `EDIT ${category.toUpperCase()}`;
            document.getElementById('itemName').value = item.name || '';
            document.getElementById('itemDescription').value = item.description || '';
            document.getElementById('itemPriority').value = item.priority || 'medium';
            
            if (item.reminder) {
                document.getElementById('itemReminder').checked = true;
                document.getElementById('reminderSetup').style.display = 'flex';
                document.getElementById('reminderTime').value = item.reminderTime || '';
                document.getElementById('reminderFrequency').value = item.reminderFrequency || 'daily';
            }
        } else {
            modalTitle.textContent = `ADD ${category.toUpperCase()}`;
        }

        modal.classList.add('active');
    }

    closeModal() {
        document.getElementById('itemModal').classList.remove('active');
        this.currentEditingId = null;
        this.currentEditingCategory = null;
    }

    handleFormSubmit(e) {
        e.preventDefault();

        const itemData = {
            name: document.getElementById('itemName').value,
            description: document.getElementById('itemDescription').value,
            priority: document.getElementById('itemPriority').value,
            reminder: document.getElementById('itemReminder').checked,
            reminderTime: document.getElementById('reminderTime').value || '09:00',
            reminderFrequency: document.getElementById('reminderFrequency').value || 'daily'
        };

        if (this.currentEditingId) {
            this.tm.updateItem(this.currentEditingCategory, this.currentEditingId, itemData);
            this.showToast(`${this.currentEditingCategory} updated successfully!`, 'success');
        } else {
            this.tm.addItem(this.currentEditingCategory, itemData);
            this.showToast(`${this.currentEditingCategory} added successfully!`, 'success');
        }

        this.renderItems(this.currentEditingCategory, this.tm[this.currentEditingCategory]);
        this.updateDashboard();
        this.closeModal();
    }

    toggleComplete(category, id) {
        const item = this.tm.getItem(category, id);
        if (item.completed) {
            this.tm.incompleteItem(category, id);
        } else {
            this.tm.completeItem(category, id);
        }
        this.renderItems(category, this.tm[category]);
        this.updateDashboard();
        this.showToast(item.completed ? `${category} marked as incomplete` : `${category} completed! 🎉`, 'success');
    }

    deleteItem(category, id) {
        if (confirm(`Are you sure you want to delete this ${category}?`)) {
            this.tm.deleteItem(category, id);
            this.renderItems(category, this.tm[category]);
            this.updateDashboard();
            this.showToast(`${category} deleted`, 'success');
        }
    }

    updateDashboard() {
        // Update stats
        document.getElementById('streakCount').textContent = this.tm.streak;
        document.getElementById('completedToday').textContent = this.tm.getCompletedToday();
        document.getElementById('activeReminders').textContent = this.tm.getAllReminders().length;
        document.getElementById('totalProgress').textContent = Math.round((this.tm.getTotalCompleted() / Math.max(1, this.tm.getTotalItems())) * 100) + '%';

        // Update overview
        this.updateProgressRing('habits', this.tm.getProgressPercentage('habits'), this.tm.habits.filter(h => h.completed).length, this.tm.habits.length);
        this.updateProgressRing('tasks', this.tm.getProgressPercentage('tasks'), this.tm.tasks.filter(t => t.completed).length, this.tm.tasks.length);
        this.updateProgressRing('work', this.tm.getProgressPercentage('work'), this.tm.work.filter(w => w.completed).length, this.tm.work.length);

        // Update upcoming reminders
        this.updateUpcomingReminders();
    }

    updateProgressRing(category, percentage, completed, total) {
        const circumference = 2 * Math.PI * 45; // radius is 45
        const offset = circumference - (percentage / 100) * circumference;

        document.getElementById(`${category}ProgressCircle`).style.strokeDashoffset = offset;
        document.getElementById(`${category}Progress`).textContent = percentage + '%';
        document.getElementById(`${category}Count`).textContent = `${completed}/${total}`;
    }

    updateUpcomingReminders() {
        const container = document.getElementById('upcomingReminders');
        const reminders = this.tm.getUpcomingReminders();

        if (reminders.length === 0) {
            container.innerHTML = '<div class="empty-state">No upcoming reminders</div>';
            return;
        }

        container.innerHTML = reminders.map(reminder => `
            <div class="reminder-item">
                <div class="reminder-item-time">${reminder.time}</div>
                <div>
                    <div class="reminder-item-name">${this.escapeHtml(reminder.name)}</div>
                    <div class="reminder-item-category">${reminder.category}</div>
                </div>
            </div>
        `).join('');
    }

    updateAnalytics() {
        // Update breakdown bars
        const habitsProgress = this.tm.getProgressPercentage('habits');
        const tasksProgress = this.tm.getProgressPercentage('tasks');
        const workProgress = this.tm.getProgressPercentage('work');

        document.getElementById('habitsBreakdown').style.width = habitsProgress + '%';
        document.getElementById('tasksBreakdown').style.width = tasksProgress + '%';
        document.getElementById('workBreakdown').style.width = workProgress + '%';

        document.getElementById('habitsBreakdownVal').textContent = habitsProgress + '%';
        document.getElementById('tasksBreakdownVal').textContent = tasksProgress + '%';
        document.getElementById('workBreakdownVal').textContent = workProgress + '%';

        // Update heatmap
        this.generateHeatmap();
    }

    generateHeatmap() {
        const container = document.getElementById('heatmapContainer');
        const last30Days = [];

        for (let i = 29; i >= 0; i--) {
            const date = new Date(Date.now() - i * 86400000);
            last30Days.push(date.toDateString());
        }

        container.innerHTML = last30Days.map(date => {
            const count = this.tm.completedDates[date] || 0;
            const hasActivity = count > 0;
            return `
                <div class="heatmap-cell ${hasActivity ? 'active' : ''}" title="${date}: ${count} completions">
                    ${count > 0 ? '●' : '○'}
                </div>
            `;
        }).join('');
    }

    startClock() {
        const updateClock = () => {
            const now = new Date();
            const timeString = now.toLocaleTimeString('en-US', { 
                hour12: false, 
                hour: '2-digit', 
                minute: '2-digit', 
                second: '2-digit' 
            });
            document.getElementById('systemClock').textContent = timeString;
        };

        updateClock();
        setInterval(updateClock, 1000);
    }

    startReminderChecker() {
        setInterval(() => {
            const now = new Date();
            const currentHour = now.getHours().toString().padStart(2, '0');
            const currentMinute = now.getMinutes().toString().padStart(2, '0');
            const currentTime = `${currentHour}:${currentMinute}`;

            this.tm.reminders.forEach(reminder => {
                if (reminder.active && reminder.time === currentTime) {
                    if (!reminder.lastTriggered || new Date(reminder.lastTriggered).toDateString() !== new Date().toDateString()) {
                        this.showReminderNotification(reminder);
                        reminder.lastTriggered = new Date().toISOString();
                        this.tm.saveToStorage('reminders', this.tm.reminders);
                    }
                }
            });
        }, 1000);
    }

    showReminderNotification(reminder) {
        document.getElementById('reminderTitle').textContent = `${reminder.name}`;
        document.getElementById('reminderMessage').textContent = `It's time for your ${reminder.category}!`;
        
        const notification = document.getElementById('reminderNotification');
        notification.classList.add('show');

        // Browser notification
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Cyber Task Nexus', {
                body: `It's time for: ${reminder.name}`,
                icon: '⚡'
            });
        }

        // Play sound
        this.playNotificationSound();

        setTimeout(() => {
            notification.classList.remove('show');
        }, 5000);
    }

    playNotificationSound() {
        // Create a simple beep sound
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.value = 800;
        oscillator.type = 'sine';

        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.5);
    }

    showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;

        container.appendChild(toast);

        setTimeout(() => {
            toast.remove();
        }, 3000);
    }

    openReminderModal(category, id) {
        const item = this.tm.getItem(category, id);
        if (!item) return;

        this.currentEditingCategory = category;
        this.currentEditingId = id;

        const modal = document.getElementById('reminderModal');
        const display = document.getElementById('reminderItemDisplay');
        const timeInput = document.getElementById('reminderModalTime');
        const freqSelect = document.getElementById('reminderModalFrequency');
        const enableCheckbox = document.getElementById('reminderModalEnabled');

        // Show item info
        display.innerHTML = `<strong>${this.escapeHtml(item.name)}</strong><br><small>${category.toUpperCase()}</small>`;

        // Set current reminder values if they exist
        if (item.reminderTime) {
            timeInput.value = item.reminderTime;
        } else {
            timeInput.value = '09:00';
        }

        if (item.reminderFrequency) {
            freqSelect.value = item.reminderFrequency;
        } else {
            freqSelect.value = 'daily';
        }

        enableCheckbox.checked = item.reminder ? true : false;

        modal.classList.add('active');
    }

    closeReminderModal() {
        document.getElementById('reminderModal').classList.remove('active');
        this.currentEditingId = null;
        this.currentEditingCategory = null;
    }

    handleReminderSubmit(e) {
        e.preventDefault();

        const reminderData = {
            reminder: document.getElementById('reminderModalEnabled').checked,
            reminderTime: document.getElementById('reminderModalTime').value,
            reminderFrequency: document.getElementById('reminderModalFrequency').value
        };

        this.tm.updateItem(this.currentEditingCategory, this.currentEditingId, reminderData);

        // Update or remove existing reminders for this item
        this.tm.reminders = this.tm.reminders.filter(r => r.itemId !== this.currentEditingId);

        if (reminderData.reminder) {
            const item = this.tm.getItem(this.currentEditingCategory, this.currentEditingId);
            this.tm.addReminder(this.currentEditingId, this.currentEditingCategory, {
                name: item.name,
                reminderTime: reminderData.reminderTime,
                reminderFrequency: reminderData.reminderFrequency
            });
            this.showToast('Reminder set successfully! ⏰', 'success');
        } else {
            this.showToast('Reminder disabled', 'info');
        }

        this.renderItems(this.currentEditingCategory, this.tm[this.currentEditingCategory]);
        this.updateDashboard();
        this.closeReminderModal();
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }

    const taskManager = new TaskManager();
    const uiManager = new UIManager(taskManager);
    uiManager.init();

    // Make globally accessible for debugging
    window.taskManager = taskManager;
    window.uiManager = uiManager;

    // Log initialization
    console.log('🚀 Cyber Task Nexus initialized successfully!');
    console.log('Access taskManager and uiManager from console');
});

// ============================================
// SERVICE WORKER REGISTRATION
// ============================================

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {
        // Service worker not available, app will work without offline support
    });
}
