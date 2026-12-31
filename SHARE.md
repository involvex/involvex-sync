# Share draft

## Audience

People who sync clipboard between Android and Windows (involvex Sync users / self-hosters).

## Announcement

Interactive remote terminal on involvex Sync: the Windows Terminal tab opens an xterm.js session against InVx Termux on the paired Android phone. Keystrokes and output stay on the LAN — they never use the Cloudflare relay. Phone **Allow remote terminal from PC** and desktop **Show phone terminal** must both be on (separate from one-shot remote Termux). Termux needs `pkg install python`. Needs a native rebuild of the Android app. Details: see the PR / repo `ROADMAP.md` Done item C2.

Calls on involvex Sync: the Windows Calls tab shows recent Android calls and can dial a number on the paired phone. Incoming rings raise a PC toast. Answer and decline stay on the phone — the app does not become the default dialer and does not carry call audio. Phone **Share calls with PC** and desktop **Show phone calls** must both be on. Needs a native rebuild of the Android app. Details: see the PR / repo `ROADMAP.md` Done item N6.

Messages inbox on involvex Sync: the Windows Messages tab lists SMS/MMS threads from the paired Android phone, can send SMS, and can save MMS attachments into the incoming-files folder. Chat apps stay on mirrored notifications and the existing reply path — their databases are never read. Phone **Share messages with PC** and desktop **Show phone messages** must both be on. Denied SMS permission falls back to a notification-only inbox. Large MMS parts prefer LAN. Needs a native rebuild of the Android app. Details: see the PR / repo `ROADMAP.md` Done item N5.

Phone photos on involvex Sync: the Windows Photos tab can browse the paired Android camera roll, save a photo, and optionally copy new shots into a PC folder by year and month. The phone must enable **Share photos with PC**; backup also needs **Photo backup to PC**. Nothing is deleted on the phone. Large photos prefer LAN. Needs a native rebuild of the Android app. Details: see the PR / repo `ROADMAP.md` Done item N4.

Notification actions on involvex Sync: mirrored Android alerts on the Windows Send tab can run the phone's action buttons, dismiss the notification on both sides, and copy a 4–8 digit one-time code without putting it in shared clipboard history. Phone **Mirror to PC** and desktop **Show phone notifications** must both be on. Needs a native rebuild of the Android app. Details: see the PR / repo `ROADMAP.md` Done item N3.

Phone quick controls on involvex Sync: from the Windows Connection tab, tray, or `isync phone`, toggle the paired Android phone's torch, Do Not Disturb, ringer, media volume, and brightness. The phone must enable **Phone quick controls** (default off). DND and ringer need notification-policy access; brightness needs Modify system settings. Missing grants fail closed with a clear status. Needs a native rebuild of the Android app. Details: see the PR / repo `ROADMAP.md` Done item N2.

## Free channels (pick one)

- GitHub README / Discussions / release notes
- Relevant Discord or forum (no spam)
- Personal social post (human posts this)

## Do not

- Paid ads, boosts, or new SaaS accounts
- Cold-message strangers at scale
