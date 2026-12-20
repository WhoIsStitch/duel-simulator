"""Builds everything in data/ and engine/ from the open-source Project Ignis files and our own card designs.

    python tools/build_data.py <CardScripts folder> <BabelCDB folder> <strings.conf> <ocgcore-wasm folder> [cardinfo.json]
    python tools/build_data.py --custom      only refresh our own cards in data/, keeping everything else

CardScripts: https://github.com/ProjectIgnis/CardScripts   BabelCDB: https://github.com/ProjectIgnis/BabelCDB
strings.conf: https://github.com/ProjectIgnis/Distribution   ocgcore-wasm: https://www.npmjs.com/package/ocgcore-wasm
cardinfo.json (optional, for printed card wording): https://db.ygoprodeck.com/api/v7/cardinfo.php

Custom cards come from ../Card Maker/designs.json when it is there, and are saved to custom/cards.json so the
simulator can also be rebuilt without the rest of the project.
"""
import glob
import json
import os
import re
import shutil
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DESIGNS = os.path.join(ROOT, '..', 'Card Maker', 'designs.json')

TYPE = dict(MONSTER=1, SPELL=2, TRAP=4, NORMAL=0x10, EFFECT=0x20, FUSION=0x40, TUNER=0x1000, SYNCHRO=0x2000, TOKEN=0x4000, QUICK=0x10000, FIELD=0x80000, XYZ=0x800000, LINK=0x4000000)
LINK_BITS = dict(bottom_left=0x1, bottom=0x2, bottom_right=0x4, left=0x8, right=0x20, top_left=0x40, top=0x80, top_right=0x100)
ATTR = dict(EARTH=1, WATER=2, FIRE=4, WIND=8, LIGHT=16, DARK=32, DIVINE=64)
RACE = dict(Warrior=1, Fairy=4, Fiend=8, Zombie=16, Pyro=128)

AGNI, PAWN, BOOGIE, HALCYON, ACESOUL, ALIATERRA, BASE = 0xfa0, 0x1fa0, 0xfa1, 0xfa2, 0xfa3, 0xfa4, 912000000
TOKEN_CODE = 912000199  # Boogie Token
SETS = {'AGNI': (0, 17), 'BOOG': (100, 17), 'HALC': (200, 11), 'ACES': (300, 20)}  # set code prefix: (card number offset, cards expected, counting the Token)
PROMPTS = {
    'Agniranga Raja': ['Add 1 "Agniranga" monster from your Deck to your hand?', "Move a Pawn to your opponent's Monster Zone",
                       "Move a Pawn to their Spell & Trap Zone", 'Promote a Pawn'],
    'Agniranga Pawn Spark': ['Add 1 "Agniranga" Spell/Trap', 'Draw 1 card', 'Special Summon this card from your hand'],
    'Agniranga Pawn Wick': ['Special Summon an "Agniranga Pawn" from your Deck', 'Add 1 "Agniranga Pawn" from your Deck', 'Add "Agniranga Raja" from your Deck'],
    'Agniranga Pawn Ember': ['Special Summon a non-Tuner from your GY', 'Add an "Agniranga" monster from your GY to your hand'],
    'Agniranga Pawn Soot': ["Special Summon this card to your opponent's field", 'Negate the effects of a face-up card'],
    'Agniranga Rani': ['Special Summon this card from your hand', 'Apply 1 of these effects', 'Add 1 "Agniranga Pawn" from your Deck',
                       "Return 1 of your Pawns from your opponent's field to the hand"],
    'Agniranga Maharani': ['Equip an opponent\'s monster to this card', 'Spend a Pawn to negate the activation', 'Special Summon "Agniranga Rani"'],
    'Agniranga Ashva': ['Special Summon this card from your hand', "Jump a Pawn to your opponent's Spell & Trap Zone", 'Special Summon a Pawn from your Deck'],
    'Agniranga Gaja': ['Special Summon this card from your hand', 'Destroy a card in a column next to a Pawn'],
    'Agniranga Ratha': ['Special Summon this card from your hand', 'Add "Agniranga Raja" from your Deck or GY to your hand'],
    'Agniranga Turaga': ['Return a card to the hand, or Special Summon a Pawn', "Jump a Pawn to your opponent's Spell & Trap Zone"],
    'Agniranga Airavata': ['Negate the activation', 'Special Summon a non-Tuner from your Deck'],
    'Agniranga Vimana': ['Banish 1 card your opponent controls', "Special Summon a Pawn to your opponent's field"],
    'Agniranga Mantri': ['Special Summon a Pawn from your Deck or GY', "Drop a Pawn into their Spell & Trap Zone"],
    'Agniranga Promotion': ['Promote a Pawn', "Move a Pawn to their Spell & Trap Zone"],
    'Agniranga Castling': ['Place "Agniranga Raja" in your Field Zone', 'Special Summon "Agniranga Ratha"?'],
    'Agniranga Gambit': ['Send a Pawn to the GY and banish a card', 'Add an "Agniranga Pawn" from your GY to your hand'],
    'Boogie Down Dance Floor': ['Add 1 "Boogie Down" monster from your Deck to your hand'],
    'Boogie Down with Mr. Dance': ['Add 1 "Boogie Down" monster from your Deck', 'Put a Boogie Token on their field'],
    'Boogie Down with DJ KCool': ['Special Summon this card from your hand', 'Add 1 "Boogie Down" Spell/Trap from your Deck'],
    'Boogie Down with Disco Diva': ['Special Summon this card from your hand', 'Fusion, Synchro, Xyz or Link Summon a "Boogie Down" monster', 'Fusion Summon', 'Synchro Summon', 'Xyz Summon', 'Link Summon'],
    'Boogie Down with Buddy Bouncer': ['Special Summon this card from your hand', 'Also put a Boogie Token on their field?'],
    'Boogie Down with Roller Blader Raver': ['Tribute a Boogie Token to Special Summon this card', 'Add a "Boogie Down" monster from your GY to your hand'],
    'Boogie Down Tango': ['Take control of a monster', 'Piercing damage'],
    'Boogie Down Lockstep': ['Negate the effects of a face-up card', 'Negate that monster effect'],
    'Boogie Down Breakspin': ['Change a monster to face-down Defense Position', 'Attach a "Boogie Down" card from your GY'],
    'Boogie Down Conga': ['Special Summon a Level 4 "Boogie Down" monster from your GY', 'Put a Boogie Token on their field', 'Draw 1 card'],
    'Boogie Down Boogeyman': ['Put Boogie Tokens on their field', 'Negate the activation and banish it'],
    'Boogie Down Rave': ['Add 1 "Boogie Down" monster from your Deck', 'Special Summon 1 "Boogie Down" monster from your Deck'],
    'You Cannot Boogie Down!': ['Put up to 2 Boogie Tokens on their field'],
    'Boogie Down Last Dance': ['Fusion Summon a "Boogie Down" Fusion Monster', 'Shuffle 3 "Boogie Down" monsters into the Deck and draw 1'],
    'Boogie Down Change Partners': ['Special Summon a "Boogie Down" monster of a new card type'],
    'Boogie Down Lights Out': ['Tribute Boogie Tokens to destroy that many cards'],
    'Boogie Token': [],
    'Halcyon Herald': ['Special Summon this card from your hand', 'Add 1 "Halcyon" monster from your Deck', 'Special Summon a Level 5 "Halcyon" monster from your Deck',
                       'Only Xyz or Synchro Monsters from the Extra Deck this turn'],
    'Halcyon Squire': ['Special Summon this card from your hand', 'Special Summon a Level 5 "Halcyon" monster from your hand or Deck', 'Special Summon a Level 5 "Halcyon" monster from your GY'],
    'Halcyon Lancer': ['Special Summon this card from your hand', 'Add 1 "Halcyon" Spell/Trap from your Deck', 'Draw 1 card'],
    'Halcyon Sentinel': ['Special Summon this card from your hand', 'Add a "Halcyon" monster from your GY to your hand', 'Xyz Summon a "Halcyon" Xyz Monster now?'],
    'Halcyon Banner': ['Add 1 "Halcyon" monster from your Deck to your hand?'],
    'Halcyon Oath': ['Special Summon 2 Level 5 "Halcyon" monsters', 'Activate from your hand', 'Xyz Summon a "Halcyon" Xyz Monster with them?'],
    'Halcyon Rally': ['Negate the effects of a face-up card', 'Also destroy it?'],
    'Halcyon Paladin Aster': ['Special Summon a Level 5 "Halcyon" monster from your hand or GY', 'Negate the activation and destroy it'],
    'Halcyon Warden Corona': ['Special Summon a Level 5 "Halcyon" monster from your Deck', 'Return a card to the hand'],
    'Halcyon Knight Eclipse': ['Attach a "Halcyon" monster from your GY', 'Banish a face-up monster'],
    'Halcyon Sovereign Solstice': ['Add 1 "Halcyon" Spell/Trap from your Deck', 'Negate the Summon and destroy it'],
    'Ace♡Soul - Salome': ['Special Summon this card from your hand', 'Send an "Ace♡Soul" or "Alia Terra" monster from your Deck to the GY', 'Draw 1 card'],
    'Ace♡Soul - Paperjack': ['Add a Spell/Trap that mentions "Ace♡Soul" from your Deck', 'Fusion Summon by banishing materials from your GY'],
    'Asha of the Alia Terra': ['Special Summon an "Alia Terra" monster from your Deck', 'Special Summon this card from the GY'],
    'Masquerade of the Alia Terra': ['Special Summon this card from your hand', 'Set a Spell/Trap that mentions "Ace♡Soul" from your Deck',
                                     'Shuffle this card into the Deck and send an "Alia Terra" monster to the GY'],
    'Lattice of the Alia Terra': ['Special Summon this card from your hand', 'Add a Level 7 or lower Zombie monster, then discard 1 card'],
    'Conix of the Alia Terra': ['Reveal a monster in your hand and Special Summon both', 'Send 1 card from your Deck to the GY', 'Banish this card to destroy the card that targeted'],
    'The Big Top of the Alia Terra': ['Add an "Ace♡Soul" or "Alia Terra" monster from your Deck?', 'Return a banished Zombie monster to the GY'],
    'Dealt the Ace of Hearts': ['Add an "Ace♡Soul" or "Alia Terra" monster from your Deck'],
    'Crossing Into Alia Terra': ['Fusion Summon an "Ace♡Soul" Fusion Monster', 'Add "Ace♡Soul - Salome" from your Deck or GY'],
    'Submerged Choir of the Alia Terra': ['Negate that activation', 'Link Summon a Zombie Link Monster now?'],
    'Ace♡Soul - Harlequade': ['Add an "Alia Terra" monster from your GY', 'Negate that effect'],
    'Ace♡Soul - Vanthe': ['Set a Spell/Trap that mentions "Ace♡Soul" from your Deck', 'Banish this card for an "Ace♡Soul" Fusion Monster 1 Level lower'],
    'Ace♡Soul - Grimnath': ['Send an "Ace♡Soul" or "Alia Terra" monster from your Deck to the GY', 'Fusion Summon with this card and a monster in your GY'],
    'Ace♡Soul - Mordane': ['Destroy up to 2 cards on the field', 'Special Summon 2 "Ace♡Soul" monsters from your GY'],
    'Ace♡Soul - Ulgrum': ['Return up to 3 banished Zombie monsters to the GY', 'Negate that activation and banish the card'],
    'Alia Terra - Eldritch Grimnath': ['Special Summon a banished Zombie monster', 'Fusion Summon with the Fusion Monster this card points to'],
    'Alia Terra - Ulgrum': ['Special Summon a Level 7 Zombie monster from your Deck or GY', "Shuffle 1 card from each player's GY or banishment into the Deck"],
    'Mordane of the Alia Terra': ['Special Summon this card from your hand', 'Destroy a Spell/Trap on the field'],
    'Encore of the Alia Terra': ['Special Summon an "Alia Terra" monster from your hand', 'Send an "Ace♡Soul" or "Alia Terra" monster from your Deck to the GY'],
    'Alia Terra - Hollow Ringmaster': ['Shuffle cards your opponent controls into the Deck'],
}


def custom_cards():
    saved = os.path.join(ROOT, 'custom', 'cards.json')
    if os.path.exists(DESIGNS):
        with open(DESIGNS, encoding='utf8') as fh:
            designs = [c for c in json.load(fh)['cards'] if c.get('setCode', '')[:4] in SETS]
        with open(saved, 'w', encoding='utf8', newline='\n') as fh:
            json.dump(designs, fh, ensure_ascii=False, indent=1)
    else:
        with open(saved, encoding='utf8') as fh:
            designs = json.load(fh)
    out = []
    for c in designs:
        prefix, num = c['setCode'][:4], c['setCode'][-3:]
        code = TOKEN_CODE if num == 'TKN' else BASE + SETS[prefix][0] + int(num)
        frame = c['frame']
        if frame == 'spell':
            t = TYPE['SPELL'] | {'Field': TYPE['FIELD'], 'Quick-Play': TYPE['QUICK']}.get(c.get('spellType'), 0)
        elif frame == 'trap':
            t = TYPE['TRAP']
        elif frame == 'token':
            t = TYPE['MONSTER'] | TYPE['NORMAL'] | TYPE['TOKEN']
        else:
            t = TYPE['MONSTER'] | TYPE['EFFECT']
            if 'Tuner' in c['abilities']:
                t |= TYPE['TUNER']
            t |= {'synchro': TYPE['SYNCHRO'], 'fusion': TYPE['FUSION'], 'xyz': TYPE['XYZ'], 'link': TYPE['LINK']}.get(frame, 0)
        if prefix == 'ACES':  # two archetypes in one set: the name says which
            setcodes = [ACESOUL] if c['name'].startswith('Ace♡Soul') else [ALIATERRA] if 'Alia Terra' in c['name'] else []
        else:
            setcodes = [] if frame == 'token' else [PAWN] if ' Pawn ' in c['name'] else [AGNI] if prefix == 'AGNI' else [HALCYON] if prefix == 'HALC' else [BOOGIE]
        mon = t & 1
        if frame == 'link':
            level, dfn = len(c['links']), sum(LINK_BITS[x] for x in c['links'])
        else:
            level, dfn = (c['level'] if mon else 0), (int(c['def']) if mon else 0)
        out.append([code, 0, setcodes, t, int(c['atk']) if mon else 0, dfn, level,
                    RACE[c['race']] if mon else 0, ATTR[c['attribute']] if mon else 0, c['name'], c['effect'], PROMPTS[c['name']]])
        assert frame == 'token' or os.path.exists(os.path.join(ROOT, 'custom', 'scripts', f'c{code}.lua')), c['name']
    for prefix, (_, n) in SETS.items():
        got = sum(1 for c in designs if c['setCode'].startswith(prefix))
        assert got == n, f'{prefix}: {got} cards, expected {n}'
    return out


def custom_only():
    """Refresh our cards and set names in data/ without the Project Ignis downloads."""
    data = os.path.join(ROOT, 'data')
    with open(os.path.join(data, 'cards.json'), encoding='utf8') as fh:
        cards = {c[0]: c for c in json.load(fh) if not BASE <= c[0] < BASE + 1000}
    for c in custom_cards():
        cards[c[0]] = c
    with open(os.path.join(data, 'cards.json'), 'w', encoding='utf8', newline='\n') as fh:
        json.dump([cards[k] for k in sorted(cards)], fh, ensure_ascii=False, separators=(',', ':'))
    path = os.path.join(data, 'strings.json')
    with open(path, encoding='utf8') as fh:
        st = json.load(fh)
    st['setname'].update(own_setnames())
    with open(path, 'w', encoding='utf8', newline='\n') as fh:
        json.dump(st, fh, ensure_ascii=False, separators=(',', ':'))
    print(f'{sum(1 for k in cards if k >= BASE)} custom cards, {len(cards)} cards in all')


def own_setnames():
    return {str(AGNI): 'Agniranga', str(PAWN): 'Agniranga Pawn', str(BOOGIE): 'Boogie Down', str(HALCYON): 'Halcyon', str(ACESOUL): 'Ace♡Soul', str(ALIATERRA): 'Alia Terra'}


def official_cards(babel):
    cards = {}
    files = [os.path.join(babel, 'cards.cdb')] + sorted(glob.glob(os.path.join(babel, 'release-*.cdb')))
    for path in files:
        db = sqlite3.connect(path)
        cols = ','.join(f't.str{i}' for i in range(1, 17))
        for row in db.execute(f'select d.id,d.alias,d.setcode,d.type,d.atk,d.def,d.level,d.race,d.attribute,t.name,t.desc,{cols} '
                              'from datas d join texts t on d.id=t.id'):
            code, alias, setcode, typ, atk, dfn, level, race, attr, name, desc = row[:11]
            sets = [s for s in ((setcode >> (16 * i)) & 0xffff for i in range(4)) if s]
            strs = [s or '' for s in row[11:]]
            while strs and not strs[-1]:
                strs.pop()
            cards[code] = [code, alias, sets, typ, atk, dfn, level, race, attr, name, (desc or '').replace('\r\n', '\n'), strs]
    return cards


def strings(path):
    out = {'system': {}, 'victory': {}, 'counter': {}, 'setname': {}}
    with open(path, encoding='utf8') as fh:
        for line in fh:
            m = re.match(r'!(system|victory|counter|setname) (\S+) (.*)', line.rstrip('\n'))
            if m:
                out[m[1]][str(int(m[2], 0))] = m[3].split('\t')[0]
    out['setname'].update(own_setnames())
    return out


def main():
    if sys.argv[1:] == ['--custom']:
        custom_only()
        return
    scripts, babel, conf, wasm = sys.argv[1:5]
    data = os.path.join(ROOT, 'data')
    dst = os.path.join(data, 'scripts')
    os.makedirs(dst, exist_ok=True)
    n = 0
    for src in glob.glob(os.path.join(scripts, '*.lua')) + [os.path.join(scripts, 'unofficial', 'proc_unofficial.lua')] \
            + glob.glob(os.path.join(scripts, 'official', '*.lua')):
        shutil.copyfile(src, os.path.join(dst, os.path.basename(src)))
        n += 1
    # the files utility.lua pulls in for every duel, so the page can fetch them all at once
    core = sorted({'constant.lua', 'utility.lua'} | {m for f in ('utility.lua',) for m in re.findall(r'Duel\.LoadScript\(["\']([\w.-]+)["\']', open(os.path.join(dst, f), encoding='utf8').read())})
    with open(os.path.join(data, 'core-scripts.json'), 'w', encoding='utf8', newline='\n') as fh:
        json.dump(core, fh)
    shutil.copyfile(os.path.join(scripts, 'COPYING'), os.path.join(ROOT, 'LICENSE'))
    cards = official_cards(babel)
    if len(sys.argv) > 5:  # printed wording for the cards whose text Project Ignis marks as unofficial
        with open(sys.argv[5], encoding='utf8') as fh:
            printed = {x['name']: x['desc'] for x in json.load(fh)['data']}
        for c in cards.values():
            if 'text is unofficial' in c[10] and printed.get(c[9]):
                c[10] = printed[c[9]].replace('\r\n', '\n')
    for c in custom_cards():
        assert c[0] not in cards
        cards[c[0]] = c
    # leave out the odd card that needs a script but doesn't have one
    have = set(os.listdir(dst)) | set(os.listdir(os.path.join(ROOT, 'custom', 'scripts')))
    cards = {k: c for k, c in cards.items() if f'c{k}.lua' in have or c[1] or c[3] & 0x4010}
    with open(os.path.join(data, 'cards.json'), 'w', encoding='utf8', newline='\n') as fh:
        json.dump([cards[k] for k in sorted(cards)], fh, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(data, 'strings.json'), 'w', encoding='utf8', newline='\n') as fh:
        json.dump(strings(conf), fh, ensure_ascii=False, separators=(',', ':'))
    for f in glob.glob(os.path.join(wasm, 'dist', '*.js')):
        if 'jspi' in f:
            continue
        shutil.copyfile(f, os.path.join(ROOT, 'engine', os.path.basename(f)))
    shutil.copyfile(os.path.join(wasm, 'LICENSE.md'), os.path.join(ROOT, 'engine', 'LICENSE-ocgcore-wasm.md'))
    print(f'{n} scripts, {len(cards)} cards, {os.path.getsize(os.path.join(data, "cards.json")) // 1024} KB of card data')


if __name__ == '__main__':
    main()
