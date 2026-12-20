# Duel Simulator

**Play it here: https://whoisstitch.github.io/duel-simulator/**

Play Yu-Gi-Oh! against a friend in your browser, with the custom Agniranga, Boogie Down, Halcyon and Ace♡Soul archetypes and almost 15,000 cards. There's nothing to install, and the rules are handled for you.

## Play a friend
1. Pick a deck and press **Open a room**.
2. Send your friend the code or the invite link.
3. When they've joined, press **Start the duel**.

Keep the page open while you play. If your friend loses the connection or reloads, they can join again with the same code and carry on. If the person who opened the room closes the page, the duel is lost.

To practise alone, press **Play the bot**. It knows the rules but isn't good at the game.

## In a duel
- **Glowing cards** can do something. Click one to see what.
- **Drag a card** from your hand to the zone you want. In the Battle Phase, drag your monster onto the one you want to attack.
- **Double-click a card** to do its only action straight away.
- **Read a card** by pointing at it. Press **Z**, or right-click it, to see it large. On a phone, tap it, or hold it to zoom. A card's menu also has **Read it large**.
- **Keyboard:** **B** Battle Phase, **M** Main Phase 2, **E** end turn, **Space** or **Enter** presses the gold button, **1–9** pick from a card's menu, **S** skips the animations playing now. Press **?** or **Keys** for the list.
- **Skip ⏩** fast-forwards the animations until your next choice.
- **Which effect?** When you're asked whether to use an effect, the question quotes that effect, and its line is highlighted in the card text. Pointing at a choice in a card's menu highlights its line too.
- **Attack preview:** when you choose what to attack, each target shows what would happen, for example "Destroys it · 500 damage".
- **Chain list:** when effects stack up, a list at the top left shows the chain. The top one happens first.
- **What next?** When you have nothing left to do, the next step's button glows.
- **Missed attacks:** if you try to end your turn while your monsters could still attack, it asks first. You can turn this off in **Settings**.
- **Quick chat:** in online duels, buttons under the board send short lines such as "Good game!".
- **Duel summary:** the end screen shows the turns played, damage dealt, the biggest hit, and how many monsters and effects each player used.
- **How to play:** a short guide opens the first time, and any time from the home page.
- **Attack for game:** when your monsters can win this turn, the simulator offers to make the attacks for you. In **Settings** you can have it just do it, or turn it off. If your opponent stops an attack and the win is gone, it hands control back to you. It never counts on a face-down monster.
- **A− and A+** change the text size.
- **Ask me to respond** sets how often you're asked whether you want to chain.
- Click a Graveyard, banished pile or Extra Deck to look through it.

## On a phone or tablet
Hold your phone **sideways**: the duel only works that way round, and the page asks you to turn it. Starting a duel on a phone goes full screen where the browser allows it.

To play on a phone at home, double-click **Start Duel Simulator.bat** on the computer. The window shows an address such as `http://192.168.1.20:8790`; open that on the phone, on the same Wi-Fi. Allow Python through the Windows firewall if asked. To keep it on the phone's home screen, use the browser's **Add to Home screen**. Away from home, just open https://whoisstitch.github.io/duel-simulator/ on the phone.

## Decks
- **Agniranga:** the pure custom deck, with hand traps but no partner archetype.
- **Agniranga Infernoble:** the custom deck with Infernoble Knights.
- **Boogie Down:** the custom disco deck. Boogie Tokens take your opponent's Monster Zones.
- **Halcyon:** the custom kingfisher knights. Every knight is Level 5, so any two make a Rank 5 Xyz or a Level 10 Synchro.
- **Ace♡Soul:** the custom ruined-circus deck. Zombies fill the GY, and "Ace♡Soul" Fusions turn into each other on your opponent's turn.
- **Snake-Eye Fire King:** a strong, modern deck.
- **Blue-Eyes White Dragon:** simple and good for learning.

You can build your own, or bring one in with **Import YDK**. Duels are single games, so there are no Side Decks. Your decks are saved in your own browser.

## Good to know
- The duel runs in the browser of whoever opened the room, so a cheater who opened it could look at your hand. Play with people you trust.
- The two browsers connect directly. A free public PeerJS server introduces them, and a strict firewall or VPN can block the connection.
- The card fonts aren't stored here either, so online the cards use ordinary fonts.
- Official card art isn't stored here. It's loaded from ygoprodeck.com while you play, and you can turn that off in Settings.

## For developers
There's no build step. Serve the folder and open it:

```
python tools/serve.py
```

Then go to http://localhost:8790. Run the tests with `npm test`.

| To do this | Do this |
|---|---|
| Add art to an Agniranga card | Save a square picture as `custom/art/<card number>.jpg`, and add the number to `custom/art/index.json` |
| Copy changes from the Card Maker's templates | `python tools/build_card_look.py` |
| Update the card data | `python tools/build_data.py --custom` after changing our own cards; the full rebuild is explained in the file |
| Change the ready-made decks | Edit and run `tools/make_decks.py` |

The Agniranga and Boogie Down card scripts are in `custom/scripts` (`agniranga.lua` and `boogie.lua` hold the shared parts). Boogie Down cards are numbered 912000101 to 912000116, and the Boogie Token is 912000199. Halcyon cards are numbered 912000201 to 912000211 (`halcyon.lua`). Ace♡Soul and Alia Terra cards are numbered 912000301 to 912000320 (`acesoul.lua` holds their shared parts).

## Credits and licence
- Rules engine: ygopro-core by the EDOPro team, through [ocgcore-wasm](https://github.com/n1xx1/ocgcore-wasm)
- Card scripts and data: [Project Ignis](https://github.com/ProjectIgnis)
- Online play: [PeerJS](https://peerjs.com)
- Card pictures: [YGOPRODeck](https://ygoprodeck.com)

The code is [AGPL-3.0](LICENSE). This is a free fan project. Yu-Gi-Oh! and its card designs belong to Konami, who have nothing to do with it.

Written by: Claude
