Preserve the established visual design, adaptive learning behavior, and code style.

Use the repository's Prettier configuration. Run `npm run format` after editing supported files and `npm run format:check` before delivery. Keep state declarations separate and use explicit blocks for conditions and loops instead of compressing unrelated statements onto a line.

Do not add unnecessary code comments. Explain changes and their reasoning in the delivery report instead.

For each task, provide a brief report directly in chat covering every added, modified, or removed file and the reason for the change. Do not create documentation or report files in the project unless explicitly requested. Update existing documentation only when necessary to keep it accurate.

Use native Node.js and PostgreSQL workflows. Do not add Docker or container deployment files unless explicitly requested.

Keep credentials and environment secrets out of tracked files and frontend bundles. Account permissions and learning results must be enforced by the server.
