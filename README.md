<p align="center">
  <img src="public/assets/FLWD-logo.png" alt="FLWD logo" width="140">
</p>

# File Link Web Download - FLWD

**An open-source, owner-managed website for organizing and sharing your own downloadable files, projects, updates and releases.**

FLWD lets creators publish download pages with links to files hosted elsewhere, without giving visitors access to the administration panel. It can run on your own computer or be deployed online using **Vercel + Supabase**.

- **Version:** 3.0.3
- **Project repository:** [CJ-Mars19x/FLWD](https://github.com/CJ-Mars19x/FLWD)
- **License:** MIT (source code)

## Features

- Download pages with titles, descriptions, tags, icons, thumbnails and external download links. An original blue and slate-gray download-arrow PNG is used when no custom icon is provided.
- Searchable download catalog with a compact tag dropdown and up to three visible tags per download card. Extra tags are still searchable and can be expanded on the download page.
- Updates & News section, with a dedicated newspaper illustration.
- YouTube video embeds and customizable social media links.
- Light and dark themes with clear moon-and-star and sun icons, customizable website title and header color.
- Owner-only administration panel at `/admin`, with bundled PNG navigation and action icons for consistent display across devices.
- Local server with persistent JSON and image storage.
- Online server powered by Vercel and Supabase.
- Server-side password verification, session management and login rate limiting.
- A permanent **View on GitHub** link on the public About page that cannot be changed through the owner panel.

## Screenshots

Click any screenshot to view it at full size.

<table>
  <tr>
    <td align="center"><a href="screenshots/screenshot%20%281%29.jpeg"><img src="screenshots/screenshot%20%281%29.jpeg" alt="FLWD screenshot 1" width="300"></a></td>
    <td align="center"><a href="screenshots/screenshot%20%282%29.jpeg"><img src="screenshots/screenshot%20%282%29.jpeg" alt="FLWD screenshot 2" width="300"></a></td>
    <td align="center"><a href="screenshots/screenshot%20%283%29.jpeg"><img src="screenshots/screenshot%20%283%29.jpeg" alt="FLWD screenshot 3" width="300"></a></td>
  </tr>
  <tr>
    <td align="center"><a href="screenshots/screenshot%20%284%29.jpeg"><img src="screenshots/screenshot%20%284%29.jpeg" alt="FLWD screenshot 4" width="300"></a></td>
    <td align="center"><a href="screenshots/screenshot%20%285%29.jpeg"><img src="screenshots/screenshot%20%285%29.jpeg" alt="FLWD screenshot 5" width="300"></a></td>
    <td align="center"><a href="screenshots/screenshot%20%286%29.jpeg"><img src="screenshots/screenshot%20%286%29.jpeg" alt="FLWD screenshot 6" width="300"></a></td>
  </tr>
  <tr>
    <td align="center"><a href="screenshots/screenshot%20%287%29.jpeg"><img src="screenshots/screenshot%20%287%29.jpeg" alt="FLWD screenshot 7" width="300"></a></td>
    <td align="center"><a href="screenshots/screenshot%20%288%29.jpeg"><img src="screenshots/screenshot%20%288%29.jpeg" alt="FLWD screenshot 8" width="300"></a></td>
    <td align="center"><a href="screenshots/screenshot%20%289%29.jpeg"><img src="screenshots/screenshot%20%289%29.jpeg" alt="FLWD screenshot 9" width="300"></a></td>
  </tr>
</table>

## Choose your server

| Feature | Local server | Online server |
| --- | --- | --- |
| Web server | Node.js | Vercel |
| Database | Local JSON | Supabase PostgreSQL |
| Image storage | Local files | Supabase Storage |
| Website access | Local computer by default | Public website |
| Owner panel | Supported | Supported |
| Cloud account required | No | Vercel and Supabase |

FLWD is a download **link catalog**, not a general-purpose file-hosting service. Downloadable files are hosted on external platforms of your choice. Uploaded website images are stored locally or in Supabase Storage, depending on your deployment.

## Requirements

- [Node.js 22](https://nodejs.org/) for local development and generating an owner password hash.
- A terminal or command prompt.
- A GitHub account, Vercel account and Supabase account for the online deployment.

No additional npm dependencies are required by this version.

## 1. Set up a local server

### Step 1 — Obtain the source code

Clone the project:

```bash
git clone https://github.com/CJ-Mars19x/FLWD.git
cd FLWD
```

Alternatively, download the source ZIP and extract it, then open a terminal in the folder containing `package.json`.

### Step 2 — Create your owner password

```bash
npm run setup:password
```

Enter a strong, unique password twice. Your password is not saved as plaintext. The setup command creates a salted scrypt password hash and saves it in the private, Git-ignored `.env.local` file.

### Step 3 — Start FLWD

```bash
npm start
```

| Page | Address |
| --- | --- |
| Public website | [http://localhost:4173](http://localhost:4173) |
| Owner panel | [http://localhost:4173/admin](http://localhost:4173/admin) |

Sign in with the original password you created, **not the generated hash**. Press Ctrl+C in the terminal to stop the server.

Local data is saved in `data/config.json` and `data/media/`. Keep private backups of this directory. Local data from old version of FLWD may be reused by copying the old data directory while the server is stopped; generate a new password hash separately.

The local server listens on loopback by default. Optional settings include `PORT` and `FLWD_DATA_DIR`. Do not expose the local server publicly without an appropriately secured HTTPS reverse proxy and a correctly configured `FLWD_ORIGIN`.

## 2. Set up an online server (Vercel + Supabase)

### Step 1 — Prepare Supabase

1. Sign in to the [Supabase Dashboard](https://supabase.com/dashboard).
2. Create a dedicated FLWD project.
3. Open **SQL Editor**, create a new query and paste the entire contents of [supabase/setup.sql](supabase/setup.sql).
4. Run the SQL script to initialize the catalog, owner sessions, login rate limiter, database functions and image storage bucket.
5. Obtain your project's HTTPS URL and server-side secret API key from the project settings.

The FLWD tables use Row Level Security with restricted client access. The `flwd-images` bucket is publicly readable because it contains published thumbnails. Never store confidential materials in that bucket.

### Step 2 — Prepare your GitHub repository

You can fork the original FLWD repository or create your own repository and upload the extracted project files. Choose a public or private repository as appropriate for your deployment.

All project files should be at the repository root, including the `public/`, `api/`, `server/`, `scripts/`, `supabase/` and `tests/` directories and the configuration files.

**Never upload your real password, `.env.local`, other private environment files, Supabase secret keys, local `data/` directory or private database backups.** The included `.gitignore` helps exclude the standard private paths. If uploading manually through GitHub, inspect your selected files yourself.

The supplied `.env.example` contains empty environment-variable placeholders and is intended for distribution.

### Step 3 — Generate your password hash

On your own computer, run:

```bash
npm run setup:password
```

Open your local `.env.local` privately and copy only the value of `FLWD_ADMIN_PASSWORD_HASH`, without surrounding quotes. Do not share it or commit it to GitHub.

### Step 4 — Configure Vercel

1. Open the [Vercel Dashboard](https://vercel.com/dashboard) and import your FLWD GitHub repository.
2. Select **Other** as the framework preset. Use Node.js 22; leave the build command empty. The supplied [vercel.json](vercel.json) configures the public directory and API routing.
3. Open project **Settings → Environment Variables** and configure:

| Variable | Value |
| --- | --- |
| `FLWD_ADMIN_PASSWORD_HASH` | Password hash generated on your computer |
| `SUPABASE_URL` | Your Supabase HTTPS project URL |
| `SUPABASE_SECRET_KEY` | Your Supabase server-side secret key |

A legacy service-role key can be used instead by setting `SUPABASE_SERVICE_ROLE_KEY` and leaving `SUPABASE_SECRET_KEY` unset. Do not use a publishable or anonymous key in its place. Treat the hash and secret API key as confidential server-side variables, never as public frontend variables.

4. Apply the variables to the Production environment. Configure Preview separately only if you intentionally want those deployments connected to a database.
5. Deploy (or redeploy) the project.
6. Visit your assigned HTTPS website URL. Add `/admin` to the URL and enter your original owner password.

Review your hosting providers' current plan limits and eligibility requirements before deployment. Online mode requires both Vercel and Supabase; local mode does not.

## Owner panel

Only the authenticated owner can manage the site.

- **Download Pages:** Create, edit and delete download pages and their file links. Tag lists are collapsed by default when they contain more than three tags. All stored tags remain editable; one to three relevant tags is recommended.
- **Updates & News:** Publish announcements and release information.
- **Site Settings:** Change website title, creator name, theme, header color, About text and social media links.
- **Images:** Upload PNG, JPEG, WebP or GIF images up to 4 MiB, or use supported external image URLs.

Local and online data are independent. Publishing a change locally does not automatically publish it online. Deleting a download page does not delete the linked external files or automatically reclaim uploaded images.

## Rules and responsible use

FLWD is intended for legitimate, safe and authorized file sharing. The following are prohibited uses of a FLWD catalog:

| Prohibited activity | What this means |
| --- | --- |
| Viruses, malware and harmful files | Do not distribute infected executables, ransomware, spyware, malicious scripts or other intentionally harmful downloads. |
| Suspicious or deceptive links | Do not link to phishing pages, scams, malicious redirects, fake download buttons or sites intended to steal credentials. |
| Unauthorized copying | Do not copy another creator's FLWD website content, branding, download listings, images or descriptions beyond what you are licensed or permitted to reuse. |
| File theft and piracy | Do not steal, leak, reupload or redistribute another person's files without authorization. Respect copyright and applicable licenses. |
| Impersonation | Do not pretend to be another FLWD creator or falsely claim ownership of someone else's project, files or identity. |
| Privacy violations | Do not publish private information, credentials, confidential documents or non-public files without appropriate authorization. |
| Abuse of services | Do not attempt to bypass owner authentication, access another instance without permission, spam visitors or disrupt websites and hosting services. |

Always verify your download links, scan files for malware before publishing, accurately label the file and its source, and obtain permission where required. Remove reported unsafe or unauthorized content promptly.

These are responsible-use guidelines for deploying and operating FLWD and publishing content through it. They do **not** add restrictions to, or replace, the MIT license governing the FLWD source code. That license permits legitimate forks, modifications and redistribution, subject to its terms. It does not automatically grant rights to other creators' files, branding or website content.

## Security and privacy

- Use a long, unique owner password. FLWD stores only a salted scrypt hash of that password in its configured environment, not the plaintext password.
- Keep the hash and Supabase secret key private. Even password hashes can be attacked offline if exposed.
- The online server uses secure, HttpOnly, SameSite=Strict session cookies and stores hashed session tokens in Supabase. Logout revokes the active session.
- Online owner sign-in attempts are globally limited to 20 per 15 minutes, so repeated failures may temporarily block legitimate sign-ins as well.
- Enable two-factor authentication on GitHub, Vercel and Supabase, use HTTPS for online access, keep dependencies and your runtime updated, and restrict access to your hosting accounts.
- To change the password, run the password setup command again. Restart the local server or update the Vercel environment variable and redeploy. Restrict or remove obsolete online deployments after a credential leak; rotate any exposed Supabase key separately.
- FLWD validates image types, signatures, size and authorized writes, but does not automatically verify or guarantee the safety of external download links or scan files for malware.
- No hosting service can guarantee absolute secrecy: an operator with control of a server could potentially access its environment or modify its login code.

If you discover a vulnerability, avoid posting working exploits, secrets or private data publicly. Report it privately to the project maintainer where possible. For an ordinary bug or feature request, use [GitHub Issues](https://github.com/CJ-Mars19x/FLWD/issues) if enabled.

## Project structure

```text
FLWD/
├── api/                  # Vercel function entry point
├── public/               # Website and owner panel
│   ├── assets/
│   │   ├── FLWD-logo.png
│   │   ├── download-icon.png
│   │   ├── news-icon.png
│   │   ├── moon-icon.png
│   │   ├── sun-icon.png
│   │   └── admin-*-icon.png  # Seven owner-panel interface icons
│   ├── index.html
│   ├── admin.html
│   └── flwd-source.zip   # Public source download
├── screenshots/          # README screenshot gallery
├── scripts/              # Password setup
├── server/               # Local server and Supabase integration
├── supabase/
│   └── setup.sql         # Database and storage setup
├── tests/                # Automated tests
├── .env.example
├── .gitignore
├── .vercelignore
├── package.json
├── vercel.json
├── LICENSE
└── README.md
```

## Testing

```bash
npm test
```

The tests cover local authentication, persistent catalog data, uploads, origin validation, fixed GitHub links and simulated Supabase operations. The Supabase tests use a simulated HTTP API; a live deployment must be tested separately using your own configured Vercel and Supabase accounts.

## Contributing

Contributions, improvements and bug reports are welcome.

1. Fork the repository.
2. Create a branch for your changes.
3. Run the tests and review your changes.
4. Open a pull request with a clear explanation.

Keep contributions free of personal data, credentials, copyrighted materials you cannot redistribute, and malicious content. When redistributing the source, retain the notices required by the license.

## Source downloads

The About page serves `public/flwd-source.zip`. Keep that file updated whenever you distribute a new version of the source code. If you extract the inner source ZIP separately, place a copy of the downloaded ZIP in the extracted project's `public/` directory as `flwd-source.zip` to retain the download button.

Only include clean source files in the archive; never bundle credentials, private configuration or local data.

## License and attribution

The FLWD source code is available under the [MIT License](LICENSE). The software is provided as-is, without warranty, as described in the license. The FLWD logo and third-party content are not automatically granted the same permissions as the source code; respect their respective owners' rights.

FLWD does not own or endorse every external download listed on independently operated FLWD websites. Each owner is responsible for the content they publish.

**Original project:** [CJ-Mars19x/FLWD](https://github.com/CJ-Mars19x/FLWD)

---

<p align="center">
  <strong>FLWD — Share your files responsibly.</strong>
</p>

---

Check out the official customized/separate version of FLWD from CJ-Mars19x: https://flwd-cjmars19x-sp.vercel.app/
