# RepoLens — Software Repository Analysis & Code Intelligence Platform

RepoLens is a full-stack MERN application designed to help developers understand and explore software repositories. Users can upload repository ZIP archives, analyze JavaScript and TypeScript source files, explore project structures, visualize module dependencies, maintain technical notes, and view repository analytics.

RepoLens performs static source-code analysis without executing uploaded code.

## Project Status

**Development:** Milestones 1–5 implemented.

The application includes authentication, repository management, static dependency analysis, an interactive dependency graph, technical notes, and analytics.

## Key Features

### 1. User Authentication
- User registration and login.
- Password hashing using bcrypt.
- JWT-based authentication.
- Protected API routes.
- User-specific repository access.

### 2. Repository Management
- Upload repository ZIP archives.
- Validate uploaded archives.
- Safely extract repository files.
- View and manage uploaded repositories.
- Delete repositories and associated data.

### 3. Repository Explorer
- Browse nested directory structures.
- Search files by name or path.
- Filter files by extension.
- View file metadata.
- Explore detected imports and exports.

### 4. Dependency Analysis
- Analyze JavaScript and TypeScript files using `@babel/parser`.
- Identify imports, exports, and module relationships.
- Resolve relative module imports.
- Classify internal, external, and unresolved dependencies.
- Identify parsing errors and dependency statistics.

### 5. Interactive Dependency Graph
- Visualize relationships between source files.
- Explore connected modules.
- Highlight selected nodes and their relationships.
- Filter and navigate dependency information.

### 6. Technical Notes
- Create, edit, and delete repository-specific notes.
- Store technical observations and implementation details.
- Associate notes with individual repositories.

### 7. Analytics Dashboard
- View repository and file statistics.
- Analyze dependency distribution.
- Explore file-extension distribution.
- Identify highly connected modules.
- Compare repository statistics.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, JavaScript, Vite |
| Styling | Tailwind CSS |
| Routing | React Router |
| API Integration | Axios |
| Dependency Visualization | React Flow (`@xyflow/react`) |
| Charts | Recharts |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs |
| File Upload | Multer |
| ZIP Processing | unzipper |
| Static Analysis | @babel/parser |
| Validation | Zod |
| Testing | Node.js `node:test`, `assert` |
| Version Control | Git, GitHub |
| AI Development Tool | Code0 |

## Application Architecture

RepoLens follows a modular client-server architecture.

```text
                 USER
                   |
                   v
          REACT FRONTEND
          (Vite Application)
                   |
             Axios REST API
                   |
                   v
          EXPRESS BACKEND
                   |
          -------------------
          |        |        |
          v        v        v
       Routes   Services  Middleware
          |        |
          |        v
          |   ANALYSIS ENGINE
          |        |
          |   ZIP Extraction
          |        |
          |   File Scanning
          |        |
          |   Babel Parsing
          |        |
          |   Dependency Analysis
          |        |
          v        v
              MONGODB
          (Mongoose Models)
```

### Architecture Explanation

1. The React frontend provides authentication, repository management, exploration, visualization, and analytics interfaces.
2. Axios communicates with the Express REST API.
3. Express routes handle incoming requests and apply authentication and validation middleware.
4. Backend services manage repository operations and static source-code analysis.
5. The analysis engine extracts and scans uploaded archives, identifies files and dependencies, and generates analysis metadata.
6. MongoDB stores user accounts, repository metadata, file information, dependencies, and technical notes.

## Project Structure

```text
RepoLens/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── context/
│   │   └── ...
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── server.js
│   ├── tests/
│   ├── .env.example
│   └── package.json
│
├── CODE0_DEVELOPMENT_LOG.md
├── README.md
└── .gitignore
```

## Installation and Setup

### Prerequisites

Install the following before running RepoLens:

- Node.js (recommended: Node.js 22 or compatible version).
- npm.
- MongoDB Atlas account or a local MongoDB instance.
- Git.
- VS Code (recommended).

### 1. Clone the Repository

```bash
git clone https://github.com/DevamSuryawanshi/RepoLens.git

cd RepoLens
```

### 2. Configure the Backend

```bash
cd server
npm install
```

Create your environment configuration using the supplied example:

```bash
cp .env.example .env
```

On Windows PowerShell, you can use:

```powershell
Copy-Item .env.example .env
```

Update the `.env` file with your own configuration. Refer to `.env.example` for the exact variable names.

Configure your MongoDB connection string, JWT secret, backend port, and frontend origin as required.

**Never commit your actual `.env` file or credentials to GitHub.**

Start the backend:

```bash
npm run dev
```

The backend health endpoint is:

```text
http://localhost:5000/api/health
```

Use the port configured in your environment if it differs from 5000.

### 3. Configure the Frontend

Open another terminal:

```bash
cd client
npm install
```

Start the frontend:

```bash
npm run dev
```

Open the Vite development URL:

```text
http://localhost:5173
```

### 4. Run Backend Tests

From the `server` directory:

```bash
npm test
```

The implemented backend test suite previously completed successfully with **66 passing tests**.

### 5. Build the Frontend

From the `client` directory:

```bash
npm run build
```

## API Overview

The backend exposes REST API endpoints under `/api`.

| Feature | Endpoint |
|---|---|
| Health Check | `GET /api/health` |
| Register | `POST /api/auth/register` |
| Login | `POST /api/auth/login` |
| Current User | `GET /api/auth/me` |
| Upload Repository | `POST /api/repositories` |
| List Repositories | `GET /api/repositories` |
| Repository Details | `GET /api/repositories/:id` |
| Delete Repository | `DELETE /api/repositories/:id` |
| Repository Files | `GET /api/repositories/:id/files` |
| File Details | `GET /api/repositories/:id/files/:fileId` |
| Dependencies | `GET /api/repositories/:id/dependencies` |
| Repository Analysis | `GET /api/repositories/:id/analysis` |
| Repository Notes | Repository-scoped notes endpoints |
| Analytics Overview | `GET /api/analytics/overview` |

Protected endpoints require a valid JWT in the Authorization header.

```text
Authorization: Bearer <your_token>
```

## Security and Error Handling

RepoLens includes several measures to improve application security and reliability:

- Password hashing using bcrypt.
- JWT authentication and protected routes.
- User-specific resource ownership checks.
- Request validation using Zod.
- HTTP security headers using Helmet.
- Rate limiting on selected authentication and upload endpoints.
- ZIP archive validation and extraction limits.
- Protection against path traversal and unsafe archive entries.
- Temporary-file cleanup.
- Static analysis without executing uploaded source code.
- Centralized API error handling.

## Testing and Validation

Backend tests cover important application areas, including:

- Authentication and validation.
- Database models.
- Repository operations.
- ZIP extraction and scanning.
- Dependency analysis.
- API authorization and ownership.
- Technical notes.
- Cascade deletion and analytics.

**Previously reported results:**
- Backend tests: 66 passed.
- Frontend production build: successful.

Live browser workflows and repository upload should also be verified in the target environment before considering the application fully tested.

## Known Limitations

- Static dependency analysis currently focuses on JavaScript and TypeScript.
- Computed import paths cannot always be resolved.
- Advanced TypeScript and bundler alias resolution is not fully supported.
- Analysis is based on static source inspection rather than executing the uploaded project.
- Large frontend dependency bundles may benefit from further code splitting.
- Repository notes are scoped to repositories rather than individual files.

## Screenshots and Demonstration

Add genuine screenshots of the running application here before submission.

Recommended screenshots:

1. Login and registration pages.
2. Main dashboard with analytics.
3. Repository upload and repository listing.
4. Repository details and analysis statistics.
5. File explorer with directory structure.
6. Interactive dependency graph.
7. Technical notes interface.

A short screen recording demonstrating the main workflows is also recommended.

## AI-Assisted Development Experience — Code0

Code0 was used during the development of RepoLens as part of the repository-understanding and AI-assisted engineering workflow.

The development activities included:

1. **Repository Architecture Exploration:** Used Code0 to understand the frontend and backend project structure, entry points, API communication, and MongoDB configuration.
2. **Authentication Flow Analysis:** Used Code0 to trace the registration and login workflow across frontend components, API services, backend routes, controllers, and authentication middleware.
3. **Frontend Authentication Review:** Used Code0 to investigate session restoration, protected routes, API interceptor behavior, and authentication-related edge cases.

Code0 explanations and recommendations were checked against the actual source files and application behavior.

Additional details and development observations are recorded in `CODE0_DEVELOPMENT_LOG.md`.

AI-assisted development was used as a support tool. Implementation decisions, testing, and final validation remain the developer's responsibility.

## Future Improvements

- Support for additional programming languages.
- Improved module resolution for TypeScript and bundler aliases.
- More advanced repository visualizations.
- Improved frontend performance through code splitting.
- Additional frontend and end-to-end automated tests.
- More detailed analysis reports and export functionality.

## Developer

**Devam Vinod Suryawanshi**

B.Tech — Computer Engineering

GitHub: https://github.com/DevamSuryawanshi

## License

This project is licensed under the MIT License.
