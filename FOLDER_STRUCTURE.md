# Folder Structure

This project is the Vite + React + TypeScript frontend for the **Hospital & Patient Management System (HPMS)** located in `Frontend`.

## Layout Overview

- `public/` - Static files served directly by Vite without compilation.
- `src/` - Main application source code.
  - `src/assets/` - Static images, icons, and local media assets.
  - `src/components/` - Reusable UI components:
    - `src/components/ui/` - Generic UI primitives (buttons, modals, input fields, badges).
    - `src/components/health/` - Healthcare-specific components (vital signs cards, allergy alerts, health booklet views).
    - `src/components/layout/` - Layout components (navbar, sidebar, header).
  - `src/contexts/` - Shared React context providers (authentication, patient session).
  - `src/hooks/` - Custom React hooks for business logic and data fetching.
  - `src/pages/` - Screen-level page views (health booklet, patient records, consultation, settings).
  - `src/router/` - Client-side route configuration and navigation setup (`router/index.tsx`).
  - `src/services/` - HTTP clients, API integration, and medical record endpoints.
  - `src/types/` - TypeScript models and entity definitions (patients, vitals, prescriptions, health booklet).
  - `src/utils/` - Pure helper functions, clinical metric formatting, and date/time helpers.
  - `src/App.tsx`, `src/main.tsx`, and `src/index.css` - Application root, entry point, and global Tailwind CSS configuration.
- `agent-docs/` - Context documents for developers and AI agents (code conventions, testing guides).
- `nginx.conf.template` - Deployment configuration with SPA fallback and environment variable substitution.
