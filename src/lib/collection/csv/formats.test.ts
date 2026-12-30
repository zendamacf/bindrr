import { describe, expect, it } from 'vitest';
import { parseImportRows } from './parseImportRows';

const ENGLISH_ID = 'fab2d8a9-ab4c-4225-a570-22636293c17d';

const MANABOX = [
  'Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,Purchase price,Misprint,Altered,Signed,Condition,Language,Proxy,Purchase price currency,Added',
  `The Wandering Emperor,NEO,Kamigawa: Neon Dynasty,42,foil,mythic,5,66482,${ENGLISH_ID},20.5,false,false,false,near_mint,ja,false,NZD,2026-12-30T06:02:27.436Z`,
  '"Brago, King Eternal",CMR,Commander Legends,516,etched,mythic,8,55972,fb8bb45f-5f65-4ee4-a64e-d5e8f758d9e9,12.1,false,false,false,near_mint,en,false,NZD,2026-12-30T06:03:09.797Z',
  '"Spock, Always Your Friend",TRK,Star Trek,253,normal,uncommon,7,117784,1be731d5-8b21-4883-91c0-dd9070b1eadd,0.65,false,false,false,near_mint,zh_CN,false,NZD,2026-12-30T06:02:52.208Z',
].join('\r\n');

const MOXFIELD = [
  '"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified","Collector Number","Alter","Proxy","Purchase Price"',
  '"2","1","Lightning Bolt","2x2","Near Mint","English","foil","","2026-12-30 06:00:00.000000","117","False","False",""',
  '"1","1","Alchemist\'s Refuge","plst","Near Mint","English","","","2022-06-15 08:21:09.760000","AVR-225","False","False",""',
  '"1","1","Sol Ring","c21","Near Mint","English","","","2022-06-15 08:21:09.760000","263","False","True",""',
].join('\r\n');

const ARCHIDEKT = [
  'Quantity,Name,Finish,Condition,Date Added,Language,Purchase Price,Tags,Edition Name,Edition Code,Multiverse Id,Scryfall ID,Collector Number',
  `5,The Wandering Emperor,Foil,NM,2026-12-30,JP,,Unsure,Kamigawa: Neon Dynasty,neo,548337,${ENGLISH_ID},42`,
  '7,"Spock, Always Your Friend",Normal,NM,2026-12-30,CS,,Unsure,Star Trek,trk,0,1be731d5-8b21-4883-91c0-dd9070b1eadd,253',
  '10,"Tahngarth, Talruum Hero",Foil,NM,2026-12-30,EN,,Unsure,Planeshift,pls,29291,6cdab0f9-7208-4555-b509-e61773ebc1f9,74★',
].join('\r\n');

describe('parseImportRows with other apps', () => {
  it('reads a ManaBox export', () => {
    const result = parseImportRows(MANABOX);
    expect(result).toMatchObject({ format: 'manabox', fatal: null, errors: [] });
    expect(result.rows.map((r) => [r.set, r.collectorNumber, r.quantity, r.finish])).toEqual([
      ['neo', '42', 5, 'foil'],
      ['cmr', '516', 8, 'etched'],
      ['trk', '253', 7, 'nonfoil'],
    ]);
  });

  it('ignores the Scryfall ID of a card that is not English', () => {
    const [japanese, english, chinese] = parseImportRows(MANABOX).rows;
    expect(japanese).toMatchObject({ language: 'ja', scryfallId: null });
    expect(english.scryfallId).toBe('fb8bb45f-5f65-4ee4-a64e-d5e8f758d9e9');
    expect(chinese).toMatchObject({ language: 'zhs', scryfallId: null });
  });

  it('reads a Moxfield export and skips proxies', () => {
    const result = parseImportRows(MOXFIELD);
    expect(result).toMatchObject({ format: 'moxfield', fatal: null });
    expect(result.rows.map((r) => [r.set, r.collectorNumber, r.quantity, r.finish])).toEqual([
      ['2x2', '117', 2, 'foil'],
      ['plst', 'AVR-225', 1, 'nonfoil'],
    ]);
    expect(result.errors).toEqual([
      { line: 4, reason: 'Proxy cards are not imported.', excluded: true },
    ]);
  });

  it('reads an Archidekt export', () => {
    const result = parseImportRows(ARCHIDEKT);
    expect(result).toMatchObject({ format: 'archidekt', fatal: null, errors: [] });
    expect(result.rows.map((r) => [r.collectorNumber, r.language, r.finish])).toEqual([
      ['42', 'ja', 'foil'],
      ['253', 'zhs', 'nonfoil'],
      ['74★', 'en', 'foil'],
    ]);
  });

  it('reads a Deckbox inventory export', () => {
    const result = parseImportRows(
      [
        'Count,Tradelist Count,Name,Edition,Edition Code,Card Number,Condition,Language,Foil,Signed,Artist Proof,Altered Art,Misprint,Printing Id,Printing Note,Tags,My Price',
        '8,0,"Brago, King Eternal",Commander Legends,cmr,516,Near Mint,English,foil,,,,,54194,Foil Etched,,$0.00',
        '10,0,"Tahngarth, Talruum Hero",Planeshift,ps,74,Near Mint,English,foil,,,,,28663,Alternate Art Foil,,$0.00',
        '',
      ].join('\n'),
    );
    expect(result).toMatchObject({ format: 'deckbox', fatal: null, errors: [] });
    expect(result.rows).toMatchObject([
      { set: '', setName: 'Commander Legends', finish: 'etched', quantity: 8 },
      { setName: 'Planeshift', collectorNumber: '74', finish: 'foil', alternateArt: true },
    ]);
  });

  it('says which columns a Deckbox list export does not have', () => {
    const result = parseImportRows('Count,Name,Type,Scryfall ID\n1,Sol Ring,Artifact,');
    expect(result.fatal).toMatch(/Edition, Card Number\..*inventory/);
  });

  it('takes the first of two collector number columns', () => {
    const result = parseImportRows(
      'Quantity,Finish,Edition Code,Collector number,Collector Number\n1,Normal,lea,161,not owned',
    );
    expect(result.rows[0].collectorNumber).toBe('161');
  });

  it('reports a language that it does not know', () => {
    const result = parseImportRows(ARCHIDEKT.replace(',JP,', ',XX,'));
    expect(result.errors).toEqual([{ line: 2, reason: 'Unknown language "XX".' }]);
  });

  it('uses the requested format and names the columns that are missing', () => {
    const result = parseImportRows('set,collector_number,quantity\nlea,1,1', 'moxfield');
    expect(result.fatal).toBe('Missing required column: Edition, Count.');
  });
});
