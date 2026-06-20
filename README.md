# StillSpace - Unified Note Taking App

🚀 A modern, feature-rich note-taking application that combines the best of Obsidian and Notion.

## Features

### 📝 Rich Text Editor
- **Tiptap-powered editor** with extensive formatting options
- **Bold, italic, underline** and advanced text styling
- **Headers, lists, code blocks** and blockquotes
- **Link and image support** with preview
- **Table insertion** and editing
- **Markdown compatibility** for seamless workflow

### 🔗 Knowledge Management
- **Obsidian-style backlinks** for connecting related notes
- **Knowledge graph visualization** to explore note relationships
- **Graph view** showing node connections and dependencies
- **Smart linking** with automatic suggestion

### 📊 Notion-like Database
- **Database views** with filtering and sorting
- **Multiple note properties** (tags, status, priority)
- **Template system** for consistent note structure
- **Database relations** between different note types

### 🎨 Modern UI/UX
- **Dark mode** by default with light mode toggle
- **Responsive design** for desktop, tablet, and mobile
- **Sidebar navigation** with quick access to views
- **Real-time search** across all notes
- **Tag system** for organization and filtering

### 🔄 Sync & Collaboration
- **Local-first storage** using localStorage
- **Export/Import** functionality (JSON format)
- **Auto-save** feature to prevent data loss
- **Version history** tracking changes over time

### ⚙️ Customization
- **Customizable themes** and appearance
- **Font size options** for accessibility
- **Quick actions** toolbar
- **Keyboard shortcuts** for power users

## Tech Stack

- **Frontend**: Vanilla JavaScript, CSS3, HTML5
- **Editor**: Tiptap/ProseMirror compatible
- **Backend**: Node.js with Express.js
- **Deployment**: Vercel (serverless)
- **Storage**: IndexedDB/LocalStorage
- **Build Tools**: Native ES modules

## Installation

### Prerequisites
- Node.js 18.x or higher
- npm or yarn package manager

### Local Setup

```bash
# Clone the repository
git clone https://github.com/sudeshnabiswas0628-sys/StillSpace.git
cd StillSpace

# Install dependencies
npm install

# Create environment file
cp .env.example .env

# Start development server
npm run dev

# Open in browser
# Navigate to http://localhost:3000
```

## Usage

### Creating Notes
1. Click "➕ New Note" button in the sidebar
2. Enter a title in the editor
3. Start typing in the content area
4. Use the toolbar for formatting
5. Add tags in the footer
6. Click "Save" to persist

### Organizing Notes
- **Dashboard**: View recent notes and statistics
- **Notes**: Browse all notes with filtering
- **Graph**: Visualize connections between notes
- **Vault**: Organize notes in folders
- **Tags**: Quick filtering by topic

### Editor Shortcuts
- `Ctrl+B` / `Cmd+B`: Bold
- `Ctrl+I` / `Cmd+I`: Italic
- `Ctrl+U` / `Cmd+U`: Underline
- `Ctrl+Z` / `Cmd+Z`: Undo
- `Ctrl+Y` / `Cmd+Y`: Redo

## Deployment

### Deploy to Vercel

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy
vercel

# Follow prompts to connect GitHub and deploy
```

### Environment Variables

Set up the following variables in Vercel:
- `NODE_ENV=production`
- `PORT=3000`
- `DATABASE_URL` (if using external database)

## API Endpoints

### Health Check
```
GET /api/health
```

### Notes
```
GET /api/notes              # Get all notes
POST /api/notes             # Create note
PUT /api/notes/:id          # Update note
DELETE /api/notes/:id       # Delete note
```

## Project Structure

```
StillSpace/
├── public/
│   ├── index.html          # Main HTML file
│   ├── js/
│   │   └── app.js          # Main application logic
│   └── styles/
│       ├── main.css        # Core styles
│       ├── editor.css      # Editor styling
│       └── sidebar.css     # Sidebar styling
├── server.js               # Express server
├── vercel.json             # Vercel configuration
├── package.json            # Dependencies
└── README.md               # Documentation
```

## Browser Support

- Chrome/Edge: Latest 2 versions
- Firefox: Latest 2 versions
- Safari: Latest 2 versions
- Mobile browsers: Modern versions (iOS Safari, Chrome Mobile)

## Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Roadmap

- [ ] Tiptap integration for advanced editing
- [ ] Real-time collaboration features
- [ ] Database backend integration
- [ ] Plugin system
- [ ] Mobile app (React Native)
- [ ] AI-powered features
- [ ] Calendar integration
- [ ] Voice notes
- [ ] OCR for image text

## License

MIT License - see LICENSE file for details

## Support

- 📧 Email: support@stillspace.app
- 🐛 Issues: [GitHub Issues](https://github.com/sudeshnabiswas0628-sys/StillSpace/issues)
- 💬 Discussions: [GitHub Discussions](https://github.com/sudeshnabiswas0628-sys/StillSpace/discussions)

## Acknowledgments

- Inspired by Obsidian's knowledge management
- Inspired by Notion's database capabilities
- Built with Tiptap for rich text editing
- Deployed on Vercel for scalability

---

**Made with ❤️ by StillSpace Team**
