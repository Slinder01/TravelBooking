import { jest } from '@jest/globals';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { FxService, parseCsvLine, parseCurrencyCodes } from './fx.service';

describe('FxService currency validation', () => {
  const realFetch = global.fetch;
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'fx-'));
    delete process.env.COUNTRIES_CSV_PATH;
  });

  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.COUNTRIES_CSV_PATH;
    rmSync(dir, { recursive: true, force: true });
  });

  const mockFetch = (impl: (...args: any[]) => any) => {
    global.fetch = jest.fn(impl) as any;
    return global.fetch as unknown as jest.Mock;
  };

  it('parses quoted CSV fields', () => {
    expect(parseCsvLine('EG,"Egypt, Arab Rep.",EGP')).toEqual(['EG', 'Egypt, Arab Rep.', 'EGP']);
    expect(parseCsvLine('a,"say ""hi""",b')).toEqual(['a', 'say "hi"', 'b']);
  });

  it('extracts codes from the currency code column, preferring it over a currency name column', () => {
    const csv = '﻿id,name,currency_name,currency_code\n1,Egypt,Egyptian pound,EGP\n2,Japan,Yen,jpy\n3,Nowhere,,\n';
    expect([...parseCurrencyCodes(csv)].sort()).toEqual(['EGP', 'JPY']);
  });

  it('rejects codes that are not in Countries.csv when the file is available', () => {
    const file = join(dir, 'Countries.csv');
    writeFileSync(file, 'name,currency\nEgypt,EGP\nUSA,USD\n');
    process.env.COUNTRIES_CSV_PATH = file;
    const fx = new FxService();

    expect(() => fx.assertCode('EGP')).not.toThrow();
    expect(() => fx.assertCode('XYZ')).toThrow(BadRequestException);
    expect(() => fx.assertCode('usd')).toThrow(BadRequestException);   // format: must be upper-case
  });

  it('falls back to the FXRatesAPI currency list when Countries.csv is missing', async () => {
    process.env.COUNTRIES_CSV_PATH = join(dir, 'missing.csv');
    mockFetch(async () => ({ ok: true, json: async () => ({ success: true, rates: { EUR: 0.9, EGP: 48 } }) }));
    const fx = new FxService();

    await expect(fx.assertSupported('egp')).resolves.toBe('EGP');
    await expect(fx.assertSupported('USD')).resolves.toBe('USD');
    await expect(fx.assertSupported('XYZ')).rejects.toThrow(BadRequestException);
  });

  it('accepts a well-formed code when FXRatesAPI is unreachable during validation', async () => {
    process.env.COUNTRIES_CSV_PATH = join(dir, 'missing.csv');
    mockFetch(async () => { throw new Error('network down'); });
    const fx = new FxService();

    await expect(fx.assertSupported('EUR')).resolves.toBe('EUR');
  });

  it('reports unavailable exchange rates as 503 when converting', async () => {
    const file = join(dir, 'Countries.csv');
    writeFileSync(file, 'name,currency\nEgypt,EGP\nUSA,USD\n');
    process.env.COUNTRIES_CSV_PATH = file;
    mockFetch(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    const fx = new FxService();

    await expect(fx.convert(10, 'USD', 'EGP')).rejects.toThrow(ServiceUnavailableException);
  });

  it('lists supported currencies from Countries.csv, then FXRatesAPI, then a default set', async () => {
    const file = join(dir, 'Countries.csv');
    writeFileSync(file, 'name,currency\nEgypt,EGP\nUSA,USD\nJapan,JPY\n');
    process.env.COUNTRIES_CSV_PATH = file;
    await expect(new FxService().listSupported()).resolves.toEqual({ source: 'countries-csv', codes: ['EGP', 'JPY', 'USD'] });

    process.env.COUNTRIES_CSV_PATH = join(dir, 'missing.csv');
    mockFetch(async () => ({ ok: true, json: async () => ({ success: true, rates: { EUR: 0.9, EGP: 48 } }) }));
    await expect(new FxService().listSupported()).resolves.toEqual({ source: 'fxratesapi', codes: ['EGP', 'EUR', 'USD'] });

    mockFetch(async () => { throw new Error('down'); });
    const fallback = await new FxService().listSupported();
    expect(fallback.source).toBe('default');
    expect(fallback.codes).toContain('EGP');
  });

  it('retains the persisted rate date across restarts and provider downtime', async () => {
    const stored = { rates: { USD: 1, EGP: 50 }, fetchedAt: 0, rateDate: '2026-12-01' };
    const connection = { db: { collection: () => ({ findOne: async () => stored }) } };
    const fx = new FxService(connection as never);
    mockFetch(async () => { throw new Error('offline'); });
    await expect(fx.convert(100, 'EGP', 'USD')).resolves.toBe(2);
    expect(fx.rateDate()).toBe('2026-12-01');
  });

  it('converts using cached rates', async () => {
    const file = join(dir, 'Countries.csv');
    writeFileSync(file, 'name,currency\nEgypt,EGP\nUSA,USD\n');
    process.env.COUNTRIES_CSV_PATH = file;
    const fetchMock = mockFetch(async () => ({ ok: true, json: async () => ({ success: true, rates: { EGP: 50 } }) }));
    const fx = new FxService();

    await expect(fx.convert(2, 'USD', 'EGP')).resolves.toBe(100);
    await expect(fx.convert(3, 'USD', 'EGP')).resolves.toBe(150);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
