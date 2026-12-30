import {
  MarketEntry,
  PriceSource,
  Server,
  SourceStatus,
} from '../../shared/types';
import { devLog } from '../util';
import { EsoHubProvider } from './eso-hub-provider';
import { MarketSnapshot, PriceProvider } from './price-provider';
import { matchTtc, TtcTable } from './ttc-table';
import { TtcSource } from './ttc-source';

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * ESO-Hub's own client refreshes daily, so its copy leads. The weekly package
 * does not, and then TTC's daily table leads. Whichever leads keeps leading
 * until it is clearly out of date: switching back and forth would look like
 * prices moving, and set off notifications.
 */
const isTtcLeading = (esoHub: SourceStatus, ttc: SourceStatus): boolean => {
  const ttcIsNewerBy = ttc.pricesFrom - esoHub.pricesFrom;
  return esoHub.isLocal
    ? ttcIsNewerBy > TWO_DAYS_MS
    : ttcIsNewerBy >= -TWO_DAYS_MS;
};

/**
 * ESO-Hub's prices, joined by TTC's where both describe the same item. ESO-Hub
 * is the foundation: without TTC everything works, only less up to date.
 */
export class CombinedProvider implements PriceProvider {
  constructor(
    private readonly esoHub: EsoHubProvider,
    private readonly ttc: TtcSource,
  ) {}

  async sync(server: Server): Promise<PriceSource[]> {
    const attempt = async (
      source: PriceSource,
      sync: Promise<void>,
    ): Promise<PriceSource[]> => {
      try {
        await sync;
        return [];
      } catch (error) {
        devLog(`Updating ${source} prices failed: ${error}`);
        return [source];
      }
    };
    const unreachable = await Promise.all([
      attempt('eso-hub', this.esoHub.sync()),
      attempt('ttc', this.ttc.sync(server)),
    ]);
    return unreachable.flat();
  }

  async revision(server: Server): Promise<string | null> {
    const [esoHub, ttc] = await Promise.all([
      this.esoHub.latestPricesFrom(server),
      this.ttc.latestPricesFrom(server),
    ]);
    return esoHub === null ? null : `${esoHub}/${ttc ?? 'none'}`;
  }

  async load(server: Server): Promise<MarketSnapshot | null> {
    const [esoHub, ttcFrom] = await Promise.all([
      this.esoHub.load(server),
      this.ttc.latestPricesFrom(server),
    ]);
    if (!esoHub) return null;

    const esoHubStatus: SourceStatus = {
      source: 'eso-hub',
      pricesFrom: esoHub.pricesFrom,
      isLocal: esoHub.isLocal,
    };
    const table = ttcFrom === null ? null : await this.loadTtc(server);
    if (ttcFrom === null || !table) {
      return { entries: esoHub.entries, sources: [esoHubStatus] };
    }

    const ttcStatus: SourceStatus = {
      source: 'ttc',
      pricesFrom: ttcFrom,
      isLocal: false,
    };
    const ttcLeads = isTtcLeading(esoHubStatus, ttcStatus);
    const matches = matchTtc(esoHub.entries, table);
    const entries = esoHub.entries.map((entry): MarketEntry => {
      const match = matches.get(entry.key);
      if (!match) return entry;
      return {
        ...entry,
        quality: entry.quality ?? match.quality,
        prices: ttcLeads
          ? [match.prices, ...entry.prices]
          : [...entry.prices, match.prices],
      };
    });
    return {
      entries,
      sources: ttcLeads ? [ttcStatus, esoHubStatus] : [esoHubStatus, ttcStatus],
    };
  }

  /** A damaged TTC file must not take ESO-Hub's prices down with it. */
  private async loadTtc(server: Server): Promise<TtcTable | null> {
    try {
      return await this.ttc.load(server);
    } catch (error) {
      devLog(`Reading TTC prices failed: ${error}`);
      return null;
    }
  }
}
