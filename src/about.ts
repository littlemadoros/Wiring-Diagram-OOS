/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 프로그램 정보 (정보 창, 화면 표시, 실행 파일 속성에 사용) */
import { tr } from './i18n';
declare const __APP_VERSION__: string;

export const APP = {
  name: tr('장비 배선도'),
  /** 에디션: 일반 / Pro (3D 설치도) */
  pro: false,
  version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
  company: 'TheFineSoft',
  planner: 'Littlemadoros',
  /** 문의 메일 */
  contact: 'littlemadoros@makerjeju.com',
};
