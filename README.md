# Tarif Bin Belal | Cybersecurity Portfolio

Personal portfolio with CTF achievements, certificates, writeups and contact info, styled like a Kali terminal.

**Live:** https://tarifzisangithubio.vercel.app

## Stack
- Plain HTML, CSS and a small `script.js`
- Hosted on Vercel (security headers in `vercel.json`)
- Contact form via Formspree

## Structure
| Path | Purpose |
|------|---------|
| `index.html` | Page content, SEO / Open Graph tags |
| `style.css` | Styling and responsive layout |
| `script.js` | Contact form (fetch) and email assembly |
| `vercel.json` | CSP and other security headers |
| `assets/optimized/` | Compressed WebP images used on the page |
| `assets/certificates/` | Original certificate files and CV |

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000
