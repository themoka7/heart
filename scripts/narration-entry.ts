// gen-narration.mjs 가 번들해서 실행하는 진입점: 모든 장면의 낭독 원고를 앱과 같은 함수로 내보낸다.
import { OBJECTS } from '../src/data';
import { sceneKey, sceneScript } from '../src/doc/script';

export const scripts = OBJECTS.flatMap((o) => o.scenes.map((_, i) => ({ key: sceneKey(o, i), sentences: sceneScript(o, i).sentences })));
