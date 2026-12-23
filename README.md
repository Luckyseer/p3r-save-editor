# Persona Save Lab

## [Open Persona Save Lab](https://luckyseer.github.io/p3r-save-editor/)

Persona Save Lab is a set of unofficial save editors that run in a web browser.
Choose a game on the start page:

- [Persona 3 Reload](https://luckyseer.github.io/p3r-save-editor/p3r/): Steam
  saves, including Episode Aigis saves, and supported decrypted saves
- [Persona 5 Royal](https://luckyseer.github.io/p3r-save-editor/p5r/): Steam
  saves, decrypted PS4 saves, and PS4 saves converted to PC

The selected file stays in the browser and the original file is never changed.

> [!WARNING]
> Save editing can cause crashes, story problems, lost progress, or an
> unloadable save. Close the game and keep an untouched backup before using an
> edited file. A valid file can still contain a combination the game does not
> expect.

# Persona 3 Reload

## Find your P3R Steam save

1. Close Persona 3 Reload.
2. Press `Win + R`.
3. Paste `%APPDATA%\SEGA\P3R\Steam` and press Enter.
4. Open the folder named with your Steam account number.
5. Copy the `SaveDataNNN.sav` file you want to edit to a safe working folder.

Each numbered file corresponds to a game save slot. Do not edit your only copy.
The location is also documented by
[SteamDB](https://steamdb.info/app/2161700/ufs/).

## Use the P3R editor

1. Open the hosted Persona Save Lab page and choose Persona 3 Reload.
2. Leave **Input format** on **Auto-detect** unless you already know the file is
   decrypted.
3. Drop your copied `.sav` file onto the page, or click the file area to choose
   it.
4. Read the warning and review the Overview screen to confirm the expected save
   was loaded.
5. Make changes in Inventory, Party, Personas, Social, or Requests. Every change appears
   in the Session changes list.
6. Select **Validate & download** when finished.
7. Keep the original backup. Rename the downloaded `_edited` file to the exact
   original filename only when you are ready to test it in game.

The editor enforces known ranges, but it cannot know whether every possible
change makes sense for the current date or story progress. Make small changes
and test them before editing more.

## Available P3R editing

- Inventory quantities, with item search and category filters
- Bulk item adding with a chosen quantity, excluding Event Items and unused IDs
- Protagonist first and last name
- Yen, play time, and difficulty
- Current combat formation, including post-departure Shinjiro selection
- Party HP, SP, level, experience, and Persona skills
- The protagonist's 12 carried Persona slots
- Persona level, experience, stats, and skills
- Velvet Room Compendium registrations, with search, filters, and bulk unlock actions
- Social stat point totals, with in-game level references
- Social Link ranks
- Elizabeth's request statuses (Not started, In progress, or Done), with search
  and status filters

Persona skills are selected from a searchable known-skill list. Party skill
editing includes Fuuka's navigator abilities, but unusual combinations may not
work correctly and can be replaced by later level-ups. Adding a Persona to the
protagonist's stock also registers its base form in the Compendium when needed,
preventing crashes caused by carried Personas with missing registrations.

Changing a request's status only updates Elizabeth's request list. Marking a
request Done does not grant its reward or remove the requested items.

Current-party editing always keeps the protagonist as leader, allows at most
three unique combat allies, and excludes Fuuka because she is the navigator.
Selecting Shinjiro shows a warning because transitions or scripted scenes may
remove him or behave incorrectly after his story departure.

## Supported P3R files

- Steam `SaveDataNNN.sav`: read and write
- Steam Episode Aigis saves: inventory, yen, play time, difficulty, Aigis's
  carried Personas, Compendium, and party HP, SP, level, and experience
- Episode Aigis party stats include playable Aigis, Metis, and the returning
  party members. Name editing, party formation, party Persona skills, Social,
  and request editing are not available for Episode Aigis.
- Episode Aigis uses its own item and Persona tables. Its inventory lists the
  DLC's equipment, with each variant's ability and user, so a specific
  version such as Cannon of Eminence with +Magic Ability can be searched by
  name or ability. Compendium entries use Episode Aigis base forms (Orpheus
  starts at level 25), and entries registered below that level can be
  repaired from the Compendium tab.
- Supported decrypted P3R save: read and write

# Persona 5 Royal

## Find your P5R Steam save

1. Close Persona 5 Royal.
2. Press `Win + R`.
3. Paste `%APPDATA%\SEGA\P5R\Steam` and press Enter.
4. Open the folder named with your Steam account number, then `savedata`.
5. Each `DATAnn` folder is one save slot. Copy the `DATA.DAT` file from the slot
   you want to edit to a safe working folder.

## PS4 saves

Export the save from your PS4 decrypted, using a save tool such as
[Apollo Save Tool](https://github.com/bucanero/apollo-ps4), and load the
`DATA.DAT` from the exported folder. After editing, rename the downloaded file
back to `DATA.DAT`, put it in the exported folder, and import that folder to
your PS4 with the same tool, which re-encrypts it for your console.

PS4 saves converted to PC (for example with
[fiber-saveutil](https://github.com/zarroboogs/fiber-saveutil)) can be edited
the same way as native Steam saves.

## Use the P5R editor

1. Open the hosted Persona Save Lab page and choose Persona 5 Royal.
2. Drop your copied `DATA.DAT` onto the page, or click the file area to choose
   it.
3. Review the Overview screen to confirm the expected save was loaded.
4. Make changes in Inventory, Party, Personas, Compendium, or Confidants.
5. Select **Validate & download**, then keep the original backup. Rename the
   downloaded `DATA_edited.DAT` to `DATA.DAT` and place it in the slot folder
   only when you are ready to test it in game.

## Available P5R editing

- Money and play time (the load-menu preview is updated to match)
- Inventory quantities for weapons, armor, accessories, items, materials,
  skill cards, and outfits, with search and category filters
- Bulk item adding with a chosen quantity, excluding key items and unused IDs
- Party HP, SP, level, and experience. Joker's level and EXP are his own;
  a teammate's level and EXP belong to their Persona.
- Teammates' Persona skills
- Joker's 12 carried Persona slots, with level, experience, stats, and skills
- Velvet Room Compendium registrations, with search, filters, and bulk unlock
  actions
- Social stat point totals (Knowledge, Charm, Proficiency, Guts, Kindness),
  with in-game level references
- Confidant ranks for Confidants already met

Key items are listed but cannot be edited because they control story progress.
Adding a Persona to Joker's stock also registers its base form in the
Compendium. Entries marked DLC should only be used when that content is owned.

## P5R limitations

- Supported files: Steam saves (save version `0x31`), decrypted PS4 saves
  (`0x2D`), and PS4 saves converted to PC. Switch, Xbox, and PS5-native saves
  are not supported.
- PS4 support was verified against decrypted saves on a computer. Test an
  edited save on your console before relying on it.
- Names and difficulty are shown but not editable. Difficulty can be changed in
  game.
- The game also keeps an older copy of part of the save. The editor updates that
  copy only where it already matched the current data, and leaves it alone
  otherwise.
- A downloaded Steam file is usually larger than the original because the
  browser's compression differs from the game's. This does not change the save
  contents. Decrypted PS4 saves keep their exact size.

# About

## Privacy

The editor is a static site with no account, analytics, upload service, or
runtime network dependency. Your selected save stays in the current browser
tab. Reference lists for items, Personas, and skills are included with the
site.

## GitHub Pages

This repository includes a GitHub Actions workflow for Pages. To publish a
fork, select **GitHub Actions** under **Settings > Pages**, then push to `main`
or run the workflow manually. The deployment contains only the start page, the
static editors, their reference data, and license.

Technical and data sources are credited on each editor page. Persona Save Lab
is licensed under the [MIT License](LICENSE).
