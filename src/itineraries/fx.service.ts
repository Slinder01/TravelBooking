import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { BadRequestException, Injectable, Logger, Optional, ServiceUnavailableException } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { isAbsolute, join } from 'path';

interface CacheEntry { rates: Record<string, number>; fetchedAt: number; rateDate: string }

/** Where the official reference dataset may live. COUNTRIES_CSV_PATH overrides these. */
const COUNTRIES_CSV_CANDIDATES = [
  'data/Countries.csv',
  'data/reference/Countries.csv',
  'reference-data/Countries.csv',
  'Countries.csv',
];

/** Minimal CSV line parser that handles quoted fields ("a, b") and escaped quotes (""). */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

/** Extracts the set of currency codes from the contents of Countries.csv. */
export function parseCurrencyCodes(csv: string): Set<string> {
  const lines = csv.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return new Set();
  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const currencyCols = header
    .map((h, i) => ({ h, i }))
    .filter(({ h }) => h.includes('currency'));
  // Prefer an explicit code column (e.g. "currency_code") over a name column (e.g. "currency_name").
  const col = (currencyCols.find(({ h }) => h.includes('code')) ?? currencyCols[0])?.i;
  if (col === undefined) return new Set();

  const codes = new Set<string>();
  for (const line of lines.slice(1)) {
    const value = parseCsvLine(line)[col] ?? '';
    for (const code of value.toUpperCase().match(/\b[A-Z]{3}\b/g) ?? []) codes.add(code);
  }
  return codes;
}

@Injectable()
export class FxService {
  private readonly logger = new Logger(FxService.name);
  private cache = new Map<string, CacheEntry>();
  constructor(@Optional() @InjectConnection() private readonly connection?: Connection) {}
  private loading?: Promise<Record<string, number>>;

  rateDate() { return this.cache.get('USD')?.rateDate ?? null; }
  private supported: Set<string> | null | undefined;   // undefined = not loaded yet, null = no CSV found

  /** Currency codes from Countries.csv, or null when the file is not available. */
  supportedCodes(): Set<string> | null {
    if (this.supported !== undefined) return this.supported;
    this.supported = null;
    const configured = process.env.COUNTRIES_CSV_PATH;
    const candidates = configured ? [configured] : COUNTRIES_CSV_CANDIDATES;
    for (const candidate of candidates) {
      const path = isAbsolute(candidate) ? candidate : join(process.cwd(), candidate);
      if (!existsSync(path)) continue;
      try {
        const codes = parseCurrencyCodes(readFileSync(path, 'utf8'));
        if (codes.size) {
          this.supported = codes;
          this.logger.log(`Loaded ${codes.size} supported currency codes from ${path}`);
        } else {
          this.logger.warn(`No currency column/codes found in ${path}`);
        }
      } catch (err: any) {
        this.logger.warn(`Could not read ${path}: ${err?.message}`);
      }
      break;
    }
    if (!this.supported) {
      this.logger.warn('Countries.csv not found; validating currency codes against FXRatesAPI instead');
    }
    return this.supported;
  }

  private async getRates(base: string): Promise<Record<string, number>> {
    if (this.loading) return this.loading;
    this.loading = this.loadRates(base);
    try { return await this.loading; } finally { this.loading = undefined; }
  }

  private async loadRates(base: string) {
    const collection = this.connection?.db?.collection<CacheEntry & { _id: string }>('fxrates');
    const hit = this.cache.get(base) ?? await collection?.findOne({ _id: base });
    if (hit) {
      this.cache.set(base, hit);
      if (new Date(hit.fetchedAt).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10)) {
        return hit.rates;
      }
    }
    try {
      const key = process.env.FXRATES_API_KEY;
      const url = `https://api.fxratesapi.com/latest?base=${encodeURIComponent(base)}${key ? `&api_key=${encodeURIComponent(key)}` : ''}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`FX API status ${res.status}`);
      const data: any = await res.json();
      if (!data?.success || !data.rates) throw new Error('Bad FX payload');
      const entry: CacheEntry = {
        rates: { ...data.rates, [base]: 1 }, fetchedAt: Date.now(),
        rateDate: new Date(data.date ?? Date.now()).toISOString().slice(0, 10),
      };
      await collection?.updateOne({ _id: base }, { $set: entry }, { upsert: true });
      this.cache.set(base, entry);
      return entry.rates;
    } catch {
      if (hit) return hit.rates;                       // stale cache beats failing
      throw new ServiceUnavailableException('Exchange rates are currently unavailable');
    }
  }

  /** Synchronous check: 3-letter format, and membership in Countries.csv when it is available. */
  assertCode(code: string) {
    if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code)) {
      throw new BadRequestException(`Invalid currency code: ${code}`);
    }
    const supported = this.supportedCodes();
    if (supported && !supported.has(code)) {
      throw new BadRequestException(`Unsupported currency code: ${code}`);
    }
  }

  /**
   * Full check used before saving amounts. Without Countries.csv, falls back to the
   * currency list known by FXRatesAPI. If the API is down, the format check alone applies.
   */
  async assertSupported(code: string) {
    code = String(code ?? '').toUpperCase();
    this.assertCode(code);
    if (this.supportedCodes()) return code;
    let known: Record<string, number> | null = null;
    try {
      known = await this.getRates('USD');
    } catch {
      /* API unavailable: cannot tell, accept the well-formed code */
    }
    if (known && code !== 'USD' && !(code in known)) {
      throw new BadRequestException(`Unsupported currency code: ${code}`);
    }
    return code;
  }

  /**
   * Currency codes users can pick (sorted). Countries.csv when available, otherwise the
   * FXRatesAPI list; if that is unreachable too, a small default set so the UI still works.
   */
  async listSupported(): Promise<{ source: 'countries-csv' | 'fxratesapi' | 'default'; codes: string[] }> {
    const fromCsv = this.supportedCodes();
    if (fromCsv) return { source: 'countries-csv', codes: [...fromCsv].sort() };
    try {
      const rates = await this.getRates('USD');
      // FXRatesAPI also returns crypto tokens (BTC, ADA, …); keep real ISO 4217 currencies only.
      const iso = new Set<string>(
        typeof (Intl as any).supportedValuesOf === 'function' ? (Intl as any).supportedValuesOf('currency') : [],
      );
      const codes = new Set(
        Object.keys(rates).filter((c) => /^[A-Z]{3}$/.test(c) && (iso.size === 0 || iso.has(c))),
      );
      codes.add('USD');
      return { source: 'fxratesapi', codes: [...codes].sort() };
    } catch {
      return { source: 'default', codes: ['AED', 'EGP', 'EUR', 'GBP', 'JPY', 'SAR', 'USD'] };
    }
  }

  async convert(amount: number, from: string, to: string): Promise<number> {
    from = from.toUpperCase(); to = to.toUpperCase();
    this.assertCode(from); this.assertCode(to);
    if (from === to) return amount;
    await this.assertSupported(from);
    await this.assertSupported(to);
    const rates = await this.getRates('USD');
    const rate = rates[to] / rates[from];
    if (!rate) throw new BadRequestException(`No exchange rate available for ${from} -> ${to}`);
    return amount * rate;
  }
}
