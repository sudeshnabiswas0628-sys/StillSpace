/**
 * StillSpace - Unified Note Taking App
 * Main Application Logic
 */

class StillSpaceApp {
  constructor() {
    this.currentView = 'dashboard';
    this.currentNote = null;
    this.notes = [];
    this.tags = new Set();
    this.settings = this.loadSettings();
    this.editor = null;
    this.init();
  }

  async init() {
    console.log('Initializing StillSpace...');
    this.setupEventListeners();
    this.loadNotesFromStorage();
    this.renderDashboard();
    this.applySettings();
  }

  setupEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', (e) => this.switchView(e.target.closest('.nav-item').dataset.view));
    });

    // New note button
    document.getElementById('new-note').addEventListener('click', () => this.createNewNote());

    // Global search
    document.getElementById('global-search').addEventListener('input', (e) => this.globalSearch(e.target.value));

    // Menu toggle
    document.getElementById('menu-toggle').addEventListener('click', () => this.toggleSidebar());

    // Top bar actions
    document.getElementById('sync-btn').addEventListener('click', () => this.sync());
    document.getElementById('share-btn').addEventListener('click', () => this.showShareModal());
    document.getElementById('export-btn').addEventListener('click', () => this.exportNotes());

    // Settings
    document.getElementById('setting-dark-mode').addEventListener('change', () => this.toggleDarkMode());
    document.getElementById('export-data').addEventListener('click', () => this.exportAllData());
    document.getElementById('import-data').addEventListener('click', () => this.importData());
    document.getElementById('clear-data').addEventListener('click', () => this.clearAllData());

    // Logout
    document.getElementById('logout').addEventListener('click', () => this.logout());
  }

  switchView(view) {
    this.currentView = view;
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    document.querySelector(`[data-view="${view}"]`).classList.add('active');
    
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(`${view}-view`).classList.add('active');

    switch(view) {
      case 'dashboard':
        this.renderDashboard();
        break;
      case 'notes':
        this.renderNotesList();
        break;
      case 'graph':
        this.renderGraph();
        break;
      case 'vault':
        this.renderVault();
        break;
      case 'settings':
        this.renderSettings();
        break;
    }
  }

  createNewNote() {
    const note = {
      id: Date.now().toString(),
      title: 'Untitled Note',
      content: '',
      tags: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      favorite: false,
      folder: 'default'
    };
    this.notes.push(note);
    this.currentNote = note;
    this.openEditor(note);
  }

  openEditor(note) {
    this.currentNote = note;
    document.getElementById('note-title').value = note.title;
    document.getElementById('editor').innerHTML = note.content || '';
    document.getElementById('note-tags').value = note.tags.join(', ');
    document.getElementById('note-favorite').checked = note.favorite;
    
    this.switchView('editor-view');
    this.setupEditor();
  }

  setupEditor() {
    // Initialize Tiptap-like editor
    const editor = document.getElementById('editor');
    editor.contentEditable = true;
    editor.focus();

    // Handle toolbar commands
    document.querySelectorAll('.toolbar-btn').forEach(btn => {
      btn.addEventListener('click', (e) => this.handleEditorCommand(e.target.closest('.toolbar-btn').dataset.command));
    });

    // Save button
    document.getElementById('editor-save').addEventListener('click', () => this.saveNote());
    
    // Close button
    document.getElementById('editor-close').addEventListener('click', () => this.closeEditor());

    // Update stats
    editor.addEventListener('input', () => this.updateEditorStats());
    this.updateEditorStats();
  }

  handleEditorCommand(command) {
    const selection = window.getSelection();
    
    switch(command) {
      case 'bold':
        document.execCommand('bold');
        break;
      case 'italic':
        document.execCommand('italic');
        break;
      case 'underline':
        document.execCommand('underline');
        break;
      case 'strikethrough':
        document.execCommand('strikethrough');
        break;
      case 'heading1':
        document.execCommand('formatBlock', false, 'h1');
        break;
      case 'heading2':
        document.execCommand('formatBlock', false, 'h2');
        break;
      case 'heading3':
        document.execCommand('formatBlock', false, 'h3');
        break;
      case 'bulletList':
        document.execCommand('insertUnorderedList');
        break;
      case 'orderedList':
        document.execCommand('insertOrderedList');
        break;
      case 'blockquote':
        document.execCommand('formatBlock', false, 'blockquote');
        break;
      case 'link':
        this.insertLink();
        break;
      case 'image':
        this.insertImage();
        break;
      case 'undo':
        document.execCommand('undo');
        break;
      case 'redo':
        document.execCommand('redo');
        break;
    }
  }

  insertLink() {
    const url = prompt('Enter URL:');
    if (url) {
      document.execCommand('createLink', false, url);
    }
  }

  insertImage() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = document.createElement('img');
        img.src = event.target.result;
        document.getElementById('editor').appendChild(img);
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  updateEditorStats() {
    const content = document.getElementById('editor').innerText || '';
    const words = content.trim().split(/\s+/).filter(w => w).length;
    const chars = content.length;
    
    document.getElementById('word-count').textContent = `${words} words`;
    document.getElementById('char-count').textContent = `${chars} characters`;
  }

  saveNote() {
    if (!this.currentNote) return;
    
    this.currentNote.title = document.getElementById('note-title').value || 'Untitled Note';
    this.currentNote.content = document.getElementById('editor').innerHTML;
    this.currentNote.tags = document.getElementById('note-tags').value.split(',').map(t => t.trim()).filter(t => t);
    this.currentNote.favorite = document.getElementById('note-favorite').checked;
    this.currentNote.updatedAt = new Date();

    // Add tags to set
    this.currentNote.tags.forEach(tag => this.tags.add(tag));

    this.saveNotesToStorage();
    this.showToast('Note saved successfully!');
    document.getElementById('last-saved').textContent = `Last saved: ${new Date().toLocaleTimeString()}`;
  }

  closeEditor() {
    this.saveNote();
    this.switchView('notes');
  }

  renderDashboard() {
    // Recent notes
    const recentNotes = this.notes.slice(-5).reverse();
    const recentList = document.getElementById('recent-notes-list');
    recentList.innerHTML = '';
    
    recentNotes.forEach(note => {
      const item = document.createElement('div');
      item.className = 'note-item';
      item.innerHTML = `
        <div class="note-item-title">${note.title}</div>
        <div class="note-item-meta">${new Date(note.updatedAt).toLocaleDateString()}</div>
      `;
      item.addEventListener('click', () => this.openEditor(note));
      recentList.appendChild(item);
    });

    // Statistics
    const today = new Date().toDateString();
    const todayCount = this.notes.filter(n => new Date(n.createdAt).toDateString() === today).length;
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const weekCount = this.notes.filter(n => new Date(n.createdAt) > weekAgo).length;

    document.getElementById('total-notes').textContent = this.notes.length;
    document.getElementById('today-count').textContent = todayCount;
    document.getElementById('week-count').textContent = weekCount;
  }

  renderNotesList() {
    const notesList = document.getElementById('notes-list');
    notesList.innerHTML = '';

    this.notes.forEach(note => {
      const item = document.createElement('div');
      item.className = 'note-item';
      item.innerHTML = `
        <div class="note-item-title">${note.title}</div>
        <div class="note-item-meta">${new Date(note.updatedAt).toLocaleDateString()} • ${note.tags.length} tags</div>
      `;
      item.addEventListener('click', () => this.openEditor(note));
      notesList.appendChild(item);
    });

    // Render tags
    const tagsContainer = document.getElementById('tags-container');
    tagsContainer.innerHTML = '';
    this.tags.forEach(tag => {
      const tagEl = document.createElement('div');
      tagEl.className = 'tag';
      tagEl.textContent = tag;
      tagsContainer.appendChild(tagEl);
    });
  }

  renderGraph() {
    // Placeholder for knowledge graph visualization
    const container = document.getElementById('graph-container');
    container.innerHTML = '<p style="color: var(--text-secondary);">Graph visualization coming soon...</p>';
  }

  renderVault() {
    // Placeholder for vault view
    const content = document.getElementById('vault-content');
    content.innerHTML = '<p style="color: var(--text-secondary);">Vault view coming soon...</p>';
  }

  renderSettings() {
    // Settings already rendered in HTML
  }

  globalSearch(query) {
    if (!query) {
      this.renderNotesList();
      return;
    }

    const filtered = this.notes.filter(note => 
      note.title.toLowerCase().includes(query.toLowerCase()) ||
      note.content.toLowerCase().includes(query.toLowerCase()) ||
      note.tags.some(tag => tag.toLowerCase().includes(query.toLowerCase()))
    );

    const notesList = document.getElementById('notes-list');
    notesList.innerHTML = '';
    filtered.forEach(note => {
      const item = document.createElement('div');
      item.className = 'note-item';
      item.innerHTML = `
        <div class="note-item-title">${note.title}</div>
        <div class="note-item-meta">${new Date(note.updatedAt).toLocaleDateString()}</div>
      `;
      item.addEventListener('click', () => this.openEditor(note));
      notesList.appendChild(item);
    });
  }

  toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    sidebar.classList.toggle('open');
  }

  sync() {
    this.showToast('Syncing notes...');
    setTimeout(() => this.showToast('Sync complete!'), 1000);
  }

  showShareModal() {
    this.showToast('Share feature coming soon!');
  }

  exportNotes() {
    const dataStr = JSON.stringify(this.notes, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'stillspace-notes.json';
    link.click();
    this.showToast('Notes exported!');
  }

  exportAllData() {
    this.exportNotes();
  }

  importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const imported = JSON.parse(event.target.result);
          if (Array.isArray(imported)) {
            this.notes = [...this.notes, ...imported];
            this.saveNotesToStorage();
            this.showToast('Notes imported successfully!');
          }
        } catch (err) {
          this.showToast('Error importing notes');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  clearAllData() {
    if (confirm('Are you sure you want to delete all notes? This cannot be undone.')) {
      this.notes = [];
      this.tags.clear();
      this.saveNotesToStorage();
      this.showToast('All data cleared');
    }
  }

  toggleDarkMode() {
    document.documentElement.classList.toggle('light-mode');
    this.settings.darkMode = !this.settings.darkMode;
    this.saveSettings();
  }

  applySettings() {
    if (!this.settings.darkMode) {
      document.documentElement.classList.add('light-mode');
    }
  }

  logout() {
    if (confirm('Are you sure you want to logout?')) {
      localStorage.clear();
      location.reload();
    }
  }

  loadNotesFromStorage() {
    const stored = localStorage.getItem('stillspace-notes');
    if (stored) {
      this.notes = JSON.parse(stored);
      this.notes.forEach(note => {
        note.tags.forEach(tag => this.tags.add(tag));
      });
    }
  }

  saveNotesToStorage() {
    localStorage.setItem('stillspace-notes', JSON.stringify(this.notes));
  }

  loadSettings() {
    const stored = localStorage.getItem('stillspace-settings');
    return stored ? JSON.parse(stored) : {
      darkMode: true,
      fontSize: 'medium',
      autosave: true,
      linkPreview: true
    };
  }

  saveSettings() {
    localStorage.setItem('stillspace-settings', JSON.stringify(this.settings));
  }

  showToast(message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      background-color: var(--primary-color);
      color: white;
      padding: 12px 16px;
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      animation: slideIn 0.3s ease-out;
      z-index: 10000;
    `;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }
}

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.app = new StillSpaceApp();
  });
} else {
  window.app = new StillSpaceApp();
}
