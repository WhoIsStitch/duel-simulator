"""Writes decks/*.json from the plain-name lists below and checks them against the card data and the TCG banlist.

    python tools/make_decks.py [ygoprodeck cardinfo json, only used for the banlist check]
"""
import json
import os
import sys
from math import comb

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = 'Agniranga '
B = 'Boogie Down '
DECKS = {
    'agniranga': {
        'name': 'Agniranga',
        'about': 'The pure chess parade, with no partner archetype. Pawns march across the board, capture backrow and promote. From "Agniranga - Tournament Build".',
        'main': [(3, A + 'Rani'), (3, A + 'Pawn Wick'), (3, A + 'Pawn Spark'), (2, A + 'Pawn Soot'), (1, A + 'Pawn Ember'), (1, A + 'Ashva'), (1, A + 'Gaja'), (1, A + 'Ratha'),
                 (3, 'Ash Blossom & Joyous Spring'), (3, 'Mulcharmy Fuwalos'), (2, 'Mulcharmy Purulia'), (2, 'Nibiru, the Primal Being'), (1, 'Droll & Lock Bird'),
                 (3, A + 'Raja'), (1, 'Terraforming'), (1, 'Bonfire'), (1, A + 'Promotion'), (1, A + 'Castling'),
                 (1, A + 'Gambit'), (3, 'Infinite Impermanence'), (3, 'Dominus Impulse')],
        'extra': [(2, A + 'Maharani'), (2, A + 'Vimana'), (2, A + 'Airavata'), (3, A + 'Turaga'),
                  (2, 'Black Rose Dragon'), (1, 'Gaia Blaze, the Force of the Sun'), (1, 'Crimson Blader'), (1, 'Vahram, the Magistus Divinity Dragon'), (1, 'Vermillion Dragon Mech')],
        'starters': [A + 'Rani', A + 'Pawn Wick', A + 'Pawn Spark', A + 'Raja', 'Terraforming', 'Bonfire'],
    },
    'boogie-down': {
        'name': 'Boogie Down',
        'about': 'Midnight disco Fiends. Boogie Tokens steal your opponent\'s seats, and every different dance on your field makes the others stronger.',
        'main': [(3, B + 'with Mr. Dance'), (3, B + 'with DJ KCool'), (2, B + 'with Disco Diva'), (2, B + 'with Buddy Bouncer'), (1, B + 'with Roller Blader Raver'),
                 (3, 'Ash Blossom & Joyous Spring'), (3, 'Mulcharmy Fuwalos'), (2, 'Mulcharmy Purulia'), (2, 'Nibiru, the Primal Being'), (1, 'Droll & Lock Bird'),
                 (3, B + 'Dance Floor'), (3, B + 'Rave'), (1, 'Terraforming'), (1, B + 'Last Dance'), (1, 'You Cannot Boogie Down!'),
                 (2, B + 'Change Partners'), (1, B + 'Lights Out'), (3, 'Infinite Impermanence'), (3, 'Dominus Impulse')],
        'extra': [(3, B + 'Conga'), (3, B + 'Lockstep'), (3, B + 'Tango'), (3, B + 'Breakspin'), (2, B + 'Boogeyman'), (1, 'S:P Little Knight')],
        'starters': [B + 'with Mr. Dance', B + 'with DJ KCool', B + 'Dance Floor', B + 'Rave', 'Terraforming'],
    },
    'agniranga-infernoble': {
        'name': 'Agniranga Infernoble',
        'about': 'The chess parade with Infernoble Knights. Durendal and Renaud work with Rani without using your Normal Summon, and Charles destroys a card when Maharani captures one.',
        'main': [(3, A + 'Rani'), (3, A + 'Pawn Wick'), (3, A + 'Pawn Spark'), (1, A + 'Pawn Soot'), (1, A + 'Pawn Ember'), (1, A + 'Ashva'), (1, A + 'Gaja'), (1, A + 'Ratha'),
                 (1, 'Infernoble Knight - Renaud'), (1, 'Infernoble Knight Ogier'), (1, 'Infernoble Knight Oliver'), (3, 'Ash Blossom & Joyous Spring'), (3, 'Mulcharmy Fuwalos'),
                 (3, A + 'Raja'), (2, A + 'Promotion'), (3, A + 'Castling'), (3, '"Infernoble Arms - Durendal"'), (1, 'Terraforming'), (1, 'Bonfire'),
                 (1, A + 'Gambit'), (3, 'Infinite Impermanence')],
        'extra': [(2, A + 'Maharani'), (3, A + 'Turaga'), (2, A + 'Airavata'), (2, A + 'Vimana'),
                  (2, 'Infernoble Knight Emperor Charles'), (1, 'Infernoble Knight Captain Roland'), (1, 'Infernoble Knight Captain Oliver'), (1, 'Black Rose Dragon'), (1, 'Crimson Blader')],
        'starters': [A + 'Rani', A + 'Pawn Wick', A + 'Pawn Spark', A + 'Raja', A + 'Castling', 'Terraforming', 'Bonfire'],
    },
    'snake-eye-fire-king': {
        'name': 'Snake-Eye Fire King',
        'about': 'A real tournament-style deck for your friend. Fire Kings come back when they are destroyed, and Snake-Eye keeps the board full.',
        'main': [(3, 'Snake-Eye Ash'), (2, 'Snake-Eye Oak'), (1, 'Snake-Eye Birch'), (3, 'Snake-Eyes Poplar'), (2, 'Snake-Eyes Flamberge Dragon'),
                 (3, 'Legendary Fire King Ponix'), (2, 'Sacred Fire King Garunix'), (1, 'Fire King High Avatar Garunix'), (1, 'Fire King Avatar Arvata'), (1, 'Fire King Courtier Ulcanix'),
                 (3, 'Ash Blossom & Joyous Spring'), (3, 'Mulcharmy Fuwalos'), (2, 'Effect Veiler'),
                 (1, 'Divine Temple of the Snake-Eye'), (3, 'Fire King Island'), (1, 'Fire King Sanctuary'), (1, 'Bonfire'), (1, 'Terraforming'), (3, 'Infinite Impermanence'), (3, 'Forbidden Droplet')],
        'extra': [(1, 'Garunix Eternity, Hyang of the Fire Kings'), (1, 'Salamangreat Raging Phoenix'), (1, 'Promethean Princess, Bestower of Flames'), (1, 'Amphibious Swarmship Amblowhale'), (1, 'Hiita the Fire Charmer, Ablaze'),
                  (1, 'I:P Masquerena'), (1, 'S:P Little Knight'), (1, 'Knightmare Unicorn'), (1, 'Knightmare Phoenix'), (1, 'Accesscode Talker'), (1, 'Linkuriboh'), (1, 'Salamangreat Almiraj'),
                  (1, 'Worldsea Dragon Zealantis'), (1, 'Number 61: Volcasaurus'), (1, 'Dharc the Dark Charmer, Gloomy')],
        'starters': ['Snake-Eye Ash', 'Snake-Eyes Poplar', 'Legendary Fire King Ponix', 'Fire King Sanctuary', 'Bonfire', 'Fire King Island', 'Terraforming'],
    },
    'blue-eyes': {
        'name': 'Blue-Eyes White Dragon',
        'about': 'Big dragons and simple plays. A good first deck for someone new to the simulator.',
        'main': [(3, 'Blue-Eyes White Dragon'), (3, 'Sage with Eyes of Blue'), (3, 'Maiden of White'), (1, 'Dictator of D.'), (3, 'Blue-Eyes Alternative White Dragon'), (1, 'Blue-Eyes Jet Dragon'),
                 (3, 'Ash Blossom & Joyous Spring'), (3, 'Effect Veiler'), (3, 'Trade-In'), (3, 'Wishes for Eyes of Blue'), (3, 'Roar of the Blue-Eyed Dragons'), (2, 'Mausoleum of White'), (2, 'The Melody of Awakening Dragon'),
                 (1, 'Ultimate Fusion'), (1, 'Monster Reborn'), (1, 'True Light'), (1, 'Majesty of the White Dragons'), (3, 'Infinite Impermanence')],
        'extra': [(2, 'Blue-Eyes Spirit Dragon'), (2, 'Blue-Eyes Ultimate Spirit Dragon'), (1, 'Azure-Eyes Silver Dragon'), (2, 'Blue-Eyes Tyrant Dragon'), (1, 'Blue-Eyes Alternative Ultimate Dragon'), (1, 'Neo Blue-Eyes Ultimate Dragon'),
                  (1, 'Number 97: Draglubion'), (1, 'Number 90: Galaxy-Eyes Photon Lord'), (1, 'Crimson Dragon'), (1, 'Spirit with Eyes of Blue'), (1, 'Hieratic Seal of the Heavenly Spheres'), (1, 'Linkuriboh')],
        'starters': ['Sage with Eyes of Blue', 'Maiden of White', 'Wishes for Eyes of Blue', 'Roar of the Blue-Eyed Dragons'],
    },
}


def main():
    with open(os.path.join(ROOT, 'data', 'cards.json'), encoding='utf8') as fh:
        cards = json.load(fh)
    by = {}
    for c in cards:
        if c[9] not in by or not c[1]:
            by[c[9]] = c[0]
    ban = {}
    if len(sys.argv) > 1:
        with open(sys.argv[1], encoding='utf8') as fh:
            for x in json.load(fh)['data']:
                ban[x['name']] = {'Forbidden': 0, 'Limited': 1, 'Semi-Limited': 2}.get(x.get('banlist_info', {}).get('ban_tcg'), 3)
    ok = True
    for key, d in DECKS.items():
        missing = [n for _, n in d['main'] + d['extra'] if n not in by]
        over = [(n, q, ban[n]) for q, n in d['main'] + d['extra'] if n in ban and q > ban[n]]
        mn, ex = sum(q for q, _ in d['main']), sum(q for q, _ in d['extra'])
        k = sum(q for q, n in d['main'] if n in d['starters'])
        p1 = 1 - comb(mn - k, 5) / comb(mn, 5)
        p2 = p1 - k * comb(mn - k, 4) / comb(mn, 5)
        print(f"{d['name']}: main {mn}, extra {ex}, starters {k}: open 1+ {p1:.1%}, 2+ {p2:.1%}", '| missing', missing, '| over the banlist', over)
        if missing or over or not 40 <= mn <= 60 or ex > 15:
            ok = False
            continue
        out = {'name': d['name'], 'about': d['about'], 'main': [by[n] for q, n in d['main'] for _ in range(q)], 'extra': [by[n] for q, n in d['extra'] for _ in range(q)]}
        with open(os.path.join(ROOT, 'decks', key + '.json'), 'w', encoding='utf8', newline='\n') as fh:
            json.dump(out, fh, ensure_ascii=False)
    with open(os.path.join(ROOT, 'decks', 'index.json'), 'w', encoding='utf8', newline='\n') as fh:
        json.dump(list(DECKS), fh)
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
