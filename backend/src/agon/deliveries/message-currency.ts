import type pg from "pg";

import type { Rate } from "../stage/currency.ts";
import { inUsDollars, messageMoney, type MessageMoney } from "../stage/message-money.ts";

/// The currency an account's prices show in, so its emails and Telegram messages match the site.
export interface MessageCurrencies {
  currencyOf(operator: string): Promise<string | null>;
  /** `picked`: chosen from the list, not followed from the country. `now`: the person changed it just now. */
  save(operator: string, c: { currency: string; picked: boolean; now: boolean }, at: Date): Promise<void>;
}

export class PostgresMessageCurrencies implements MessageCurrencies {
  private readonly pool: pg.Pool;
  constructor(pool: pg.Pool) {
    this.pool = pool;
  }

  async currencyOf(operator: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ currency: string }>("select currency from agon_message_currencies where operator = $1", [operator.toLowerCase()]);
    return rows[0]?.currency ?? null;
  }

  /// Opening Agon on another device never undoes a currency the person picked; only a new choice does.
  async save(operator: string, c: { currency: string; picked: boolean; now: boolean }, at: Date): Promise<void> {
    await this.pool.query(
      `insert into agon_message_currencies (operator, currency, picked, updated_at) values ($1, $2, $3, $4)
       on conflict (operator) do update set currency = excluded.currency, picked = excluded.picked, updated_at = excluded.updated_at
        where $5 or not agon_message_currencies.picked`,
      [operator.toLowerCase(), c.currency, c.picked, at, c.now],
    );
  }
}

export type MoneyFor = (operator: string | null) => Promise<MessageMoney>;

/// How to write money to one person. Dollars when nothing is saved or anything fails.
export function moneyFor(deps: { currencies: Pick<MessageCurrencies, "currencyOf">; rate: (currency: string | null) => Promise<Rate>; log?: (m: string) => void }): MoneyFor {
  return async (operator) => {
    if (!operator) return inUsDollars();
    try {
      return messageMoney(await deps.rate(await deps.currencies.currencyOf(operator)));
    } catch (error) {
      deps.log?.(`message currency not read: ${(error as Error).message}`);
      return inUsDollars();
    }
  };
}
