# Pickup controls for the restaurant: design

Status: approved 2026-12-25, then changed by the user the same day: slider, any passcode length, and ordering up to 15 minutes before close whatever the wait. Items marked **(my call)** were the builder's choices, shown to the user before approval.

## Why

The owners run the restaurant and need to slow down or stop online orders
themselves, from a phone or tablet. Today the wait time only changes with a redeploy.

## What the staff page does

Two things only:

1. Change the wait time for new orders.
2. Pause and resume online orders.

## Not included

- Closing future days or blocking times. Closures are still handled through the hours in Square.
- Approving, changing, cancelling or refunding individual orders.
- Editing weekly hours or the normal rules (prep time, busy windows, last pickup).

## The staff page

At `/staff`, in Chinese, not linked from the public site and hidden from search
engines. One column, large buttons. The customer site stays in English.

Simplified Chinese.

```
Ginger 自取订单
正在接单                         (Taking orders)

新订单等候时间                   (Wait for new orders)
0 ————●———— 90   45分钟         (slider, steps of 5)
[恢复正常]                       (Back to normal)

[暂停接单]                       (Pause orders)
```

While paused, the top line reads 已暂停接单 (Orders paused) and the button becomes
[恢复接单] (Resume orders).

A change shows as saved only once the server confirms it. On failure, the page
says so in Chinese and keeps the old state.

## Rules

**Wait time**
- A slider from 0 to 90 minutes in steps of 5.
- Affects new orders only. Orders already placed keep their pickup time.
- Changes the time customers are quoted. It never closes ordering, even if the quoted time is past closing.
- Replaces the automatic wait, including the busy-window wait. "Back to normal" returns to the automatic wait. **(my call)**
- Moves the ASAP estimate and the earliest time a customer can schedule.

**Closing time**
- Ordering for today stops 15 minutes before the day's final close, every day, whatever the wait.
- The mid-day break works as before: ASAP stops when the automatic wait would run past the start of the break. **(my call)**
- Lunch-only items are judged by the automatic wait too, so a longer wait doesn't block them. **(my call)**
- An ASAP order sent to Square carries the quoted wait, so the kitchen and the customer see the same time. **(my call)**
- Scheduled tickets print at 10:30am on the pickup day, whatever the wait (added by the user 2026-12-25).

**Pause and resume**
- Pausing stops every new online order, including orders scheduled for later days. Orders already placed are unaffected.
- Customers can still browse. They see, in English, "Online ordering is paused, please call us" with the phone number.

**If they forget to change it back (my call)**
- Both settings end at closing time that day, so a forgotten pause can't block the next day. If set after closing, they last through the next open day.
- The page shows when the current setting ends.

**Checkout**
- The server applies the same rules again, so an old open page can't get around them.
- If the wait got longer while a customer was ordering, checkout stops, shows the new wait and lets them try again, so they don't pay expecting the old time.
- Limit: a customer already on Square's payment page can still pay after a change.

## Getting in

- One shared passcode, stored as a Cloudflare secret and never in the code. The user types it into Cloudflare.
- A device stays signed in with no planned expiry. Browsers cap this at about 400 days, so each visit renews it.
- Changing the passcode signs out every device, for example if a phone is lost.
- Wrong passcodes never lock anyone out, and there is no minimum length (the user's choice). A short passcode can be guessed; whoever does could change the wait or pause orders, but sees no orders, customer or payment data.
- The sign-in cookie is signed, unreadable by page scripts, and sent only to this site.

## Approaches

| Way | Trade-off |
|---|---|
| **Private page on this site (picked)** | Simple for the owners. We maintain a page, a passcode and a small database |
| Only use Square's hours | Nothing to build, but no wait time, and a pause means editing hours and undoing it by hand |
| Edit settings in Cloudflare | Little to build, but technical, in English, and needs a redeploy |

## How it's built (my calls)

- **Storage:** a small Cloudflare D1 database holding only the current wait, the pause, and when each ends. Changes apply to the next request; Cloudflare's simpler KV store can take a minute or more to catch up, too slow for a pause.
- **Pickup rules:** these settings become an input to the existing pickup calculation, so the menu and checkout share one implementation.
- **Freshness:** read on every request, outside the 60-second menu cache. A customer's open page updates when it reloads or at checkout.
- **If the database can't be read:** the menu still shows, but ordering is off with "please call us", so a pause is never ignored.
- **If the database was never connected:** the site works as it does today, and the staff page says setup is unfinished.
- No new runtime packages.

## Setup for the user

In Cloudflare: create the database, connect it to the site, and add two secrets (the passcode and a random signing key). The README will have the steps.

## Testing

- Unit tests for the wait, pause, expiry at closing, time zones and lunch-only items.
- Function tests for sign-in, saving, database failure and checkout rejection.
- Browser tests for the Chinese staff page at phone size, and for the paused and longer-wait messages customers see.
