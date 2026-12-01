/** 방문 통계 이벤트 (Google Analytics). gtag 가 없으면(로컬·차단·ID 미설정) 아무것도 하지 않는다 — to3d 와 같음 */
type Gtag = (cmd: 'event', name: string, params?: Record<string, string | number>) => void;

export function track(name: string, params?: Record<string, string | number>) {
  try {
    (window as unknown as { gtag?: Gtag }).gtag?.('event', name, params);
  } catch {
    /* 통계 실패는 무시 */
  }
}

/** 장면 이동은 해시만 바뀌어 GA가 못 세므로 직접 보낸다. 같은 장면 중복은 건너뜀 */
let lastScene = '';
export function trackScene(key: string, objectName: string, sceneTitle: string, category: string) {
  if (key === lastScene) return;
  lastScene = key;
  track('scene_view', { scene_key: key, object_name: objectName, scene_title: sceneTitle, category });
}
