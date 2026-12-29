This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Lead notifications and Google Sheets setup

The project inquiry form sends validated leads to `/api/lead` before opening WhatsApp. Configure at least one delivery destination. If neither destination is configured, the server writes the structured lead payload to its console and allows the WhatsApp handoff. If all configured destinations fail, the form asks the visitor to retry instead of handing off an unlogged lead.

### Save leads to a Google Sheet (free)

1. Create a Google Sheet for incoming leads.
2. In the sheet, open **Extensions → Apps Script**, replace the editor contents with this script, and save:

   ```javascript
   function doPost(e) {
     const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
     const lead = JSON.parse(e.postData.contents);

     if (sheet.getLastRow() === 0) {
       sheet.appendRow([
         "Submitted At",
         "Name",
         "Email",
         "Phone",
         "Service",
         "Budget",
         "Project Details",
         "Lead Score",
         "Status"
       ]);
     }

     sheet.appendRow([
       lead.submittedAt,
       lead.name,
       lead.email,
       lead.phone,
       lead.service,
       lead.budgetLabel,
       lead.message,
       lead.leadScore,
       lead.status
     ]);

     return ContentService
       .createTextOutput(JSON.stringify({ success: true }))
       .setMimeType(ContentService.MimeType.JSON);
   }
   ```

3. In Apps Script, select **Deploy → New deployment**, choose **Web app**, set **Execute as** to your account, and allow access to **Anyone**. Deploy and approve Google's authorization prompt.
4. Copy the Web app URL ending in `/exec`. Treat it as a public write endpoint; anyone who obtains it may submit rows.
5. Run `cp .env.example .env.local`, add the URL as `GOOGLE_SHEETS_WEBHOOK_URL`, and restart the Next.js server. For production, add the same variable in your hosting provider's environment settings and redeploy.

Telegram alerts are optional. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in the same environment settings to enable them alongside Sheets. Never expose these values as `NEXT_PUBLIC_*` variables.
