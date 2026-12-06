/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
// tools/manual.mjs 의 형식 (vite.config.ts·테스트용)
import type { Plugin } from 'vite';
export const REPO_URL: string;
export const MANUAL_LANGS: { code: string; dir: string; name: string; title: Record<string, string> }[];
export function makeSlugger(): (text: string) => string;
export function buildManual(opts: { root: string; edition?: 'standard' | 'pro'; version?: string }): Map<string, Buffer | string>;
export function manualPlugin(opts: { root: string; edition: 'standard' | 'pro'; version: string }): Plugin;
