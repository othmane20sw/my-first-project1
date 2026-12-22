# Higgsfold: personal image and video studio

**Why.** One person wants a Higgsfield-style studio of their own: write a prompt, pick a model, get an image or a clip. It uses their own OpenRouter key. The name, look and presets are original, not a copy of Higgsfield.

**Goals.** Images; video from text or from an image; original style and camera presets; a gallery with prompt and cost; the price shown before Generate; a daily spending limit; a demo mode that needs no key.

**Not goals.** Accounts, payments, other users, public hosting.

**Would be a failure.** The key reaching the browser or git; paying twice for one click; a charge the person was not shown.

**Approaches.** (1) Runs on the person's PC with Node: free, key and files stay there. (2) Hosted online: works from a phone, but needs hosting, a password and paid storage. Chosen: 1.

**Calls made by the builder.** No npm packages, so nothing to install but Node. The server listens on 127.0.0.1 only and checks Host and Origin. Generation requests are never retried automatically. Video jobs are saved, so closing the app does not lose a paid clip. When a price cannot be worked out, the person must tick a box first. Pending estimates count toward the daily limit.

## Second version: name and look

The owner chose the name Higgsfold and asked for a real site design. The name leads the look: a picture is a folded sheet that opens. The home page shows one scene across five folds, each fold in another style. A finished image opens the same way in the studio. The name is close to Higgsfield, so the footer says there is no link between them, and the name should change before any public or commercial release.
