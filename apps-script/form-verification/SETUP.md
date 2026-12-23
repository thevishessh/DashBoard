# Form submissions: Apps Script setup

Everything runs as **osd.registrar@culko.in**.

## What is installed (2 Dec 2026)
- Response Sheet: "Student Document Verification – Registrar Office (Responses)", linked to the Form.
- Apps Script project **"Form Submissions - Dashboard"** (script.google.com → My Projects). It is a standalone project
  that opens the response Sheet by `SHEET_ID` at the top of `Code.gs`.
- Trigger: `onFormSubmit` on that Sheet. Each new response's files move into `<UID> - <Full Name>` in the root folder.
- Trigger: `weeklyBackup`, every Monday 7 am: saves the dashboard's data to the Drive folder "Registrar dashboard backups".
  Added by running **setupBackup** once (it needs the scopes in `appsscript.json`, so paste that file too).
- Web App: Execute as Me, access Anyone (protected by the token). Its URL and token are `FORM_SCRIPT_URL` and
  `FORM_SCRIPT_TOKEN` in `.env.development.local` and in Vercel (Production, Secret).
- The token is the Script Property `DASHBOARD_TOKEN` (Project Settings → Script Properties).

## After changing Code.gs
1. Paste the new `Code.gs` into the project and press **Ctrl+S**.
2. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. The URL stays the same.

## After changing the Form
Run **checkHeaders** and read the log. `NOT FOUND: …` names a question the script cannot match.
A document the Form does not ask for (today: Character Certificate) is simply left out.

## Let staff open the files
In Drive, share the root student folder with each staff member's university account (**Viewer**).
Never use "Anyone with the link".

## Change the token
Delete `DASHBOARD_TOKEN` in Script Properties, run **setup** (it logs a new token), then update `FORM_SCRIPT_TOKEN`
in `.env.development.local` and in Vercel, and redeploy the dashboard.
