/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as apartments from "../apartments.js";
import type * as auth from "../auth.js";
import type * as demo from "../demo.js";
import type * as director from "../director.js";
import type * as expenses from "../expenses.js";
import type * as frontdesk from "../frontdesk.js";
import type * as guests from "../guests.js";
import type * as housekeeping from "../housekeeping.js";
import type * as lib_money from "../lib/money.js";
import type * as lib_session from "../lib/session.js";
import type * as lib_stay from "../lib/stay.js";
import type * as payments from "../payments.js";
import type * as reservations from "../reservations.js";
import type * as security from "../security.js";
import type * as seed from "../seed.js";
import type * as settings from "../settings.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  apartments: typeof apartments;
  auth: typeof auth;
  demo: typeof demo;
  director: typeof director;
  expenses: typeof expenses;
  frontdesk: typeof frontdesk;
  guests: typeof guests;
  housekeeping: typeof housekeeping;
  "lib/money": typeof lib_money;
  "lib/session": typeof lib_session;
  "lib/stay": typeof lib_stay;
  payments: typeof payments;
  reservations: typeof reservations;
  security: typeof security;
  seed: typeof seed;
  settings: typeof settings;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
