# Hangout Sesh

Find a time everyone's free, and make the plan. Built for phones, with no accounts or passwords.

- **Best times:** the times in the next two weeks when the most people are free
- **Hangouts:** suggest one, edit it, delete it, and answer "I'm in", "Maybe" or "Can't"
- **Calendar:** add your work schedule once, mark days off or one-time plans, and tap any day to start a hangout
- **Meal wheel:** everyone adds places to eat, then spin to decide
- **Invite, repeat and undo:** send a ready-made invite, redo a past hangout, or undo a delete
- **Export:** add a hangout to Google Calendar, Apple Calendar or any app that opens `.ics` files
- **Guide:** a short "How it works" opens the first time someone enters a group
- **Groups:** friends join from one invite link by typing a name. A private link signs you in on another phone

Friends see when you're busy, never the label ("Work", "Class").

**Live at https://hangout-sesh-three.vercel.app**

## Run it

```sh
npm install
npm run dev     # http://localhost:3000
npm test        # rules, scheduling and the API
```

Without a `.env.local`, `npm run dev` saves shared groups to `.data/db.json` on this computer. To use Supabase:

1. Create a project and run `supabase/schema.sql` in its SQL editor
2. Copy `.env.example` to `.env.local` and fill in the project URL and secret key
3. Restart `npm run dev`

The secret key belongs only in `.env.local` and the web host's settings. Never commit it.

**With `.env.local` filled in, `npm run dev` uses the live database**, so changes made there show up for everyone.

## Put changes online

Run `npm test`, then push to `main`. Vercel builds it and updates the live site. If the build fails, the site stays on the last working version.

To try it on a phone, connect it to the same Wi-Fi and open `http://<this computer's IP>:3000`. Start the group from that address too, so its invite links work on other phones.

## Where things are

| Folder | Contents |
|---|---|
| `lib` | Scheduling, hangout rules and calendar export, with tests. `store.ts` is what the screens read and change |
| `lib/server` | The API: who may do what, and where groups are saved |
| `supabase` | Database setup |
| `components` | The screens |
| `app` | Page setup, colors and fonts |

## Next

- Optional Google Calendar connection that fills in busy times
