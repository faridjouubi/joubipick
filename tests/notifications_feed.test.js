import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotificationsAndNewsFeed,
  markNotificationsRead,
  clearReadNotifications
} from '../src/services/notificationsFeed.js';
import { GOVERNANCE_ROLES } from '../src/domain/profileAccess.js';

function withMockStorage(fn) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    return fn();
  } finally {
    delete globalThis.localStorage;
  }
}

test('Notificaciones y Novedades diferencian por perfil y el contador baja a 0 al marcar leídas', () => {
  withMockStorage(() => {
    clearReadNotifications();
    const piFeed = buildNotificationsAndNewsFeed({ profile: 'PI', governanceRole: GOVERNANCE_ROLES.USER });
    const peFeed = buildNotificationsAndNewsFeed({ profile: 'PE', governanceRole: GOVERNANCE_ROLES.USER });

    assert.ok(piFeed.catalogEvents.some((e) => e.kind === 'Investigación'));
    assert.ok(piFeed.catalogEvents.some((e) => e.kind === 'Concurso'));
    assert.ok(piFeed.catalogEvents.some((e) => e.kind === 'Misión'));
    assert.ok(piFeed.news.length >= 4);
    assert.ok(piFeed.totalUnread > 0);

    // PE recibe avisos de pagos y compra/venta AD; PI recibe invitación a verificar PE
    assert.ok(peFeed.notifications.some((n) => n.id === 'notif-payment-status'));
    assert.ok(!piFeed.notifications.some((n) => n.id === 'notif-payment-status'));
    assert.ok(piFeed.notifications.some((n) => n.id === 'notif-pi-upgrade-hint'));

    // Al marcar todo leído, totalUnread llega a 0 (oculta #notif-fab)
    assert.ok(piFeed.notifications.every((n) => n.isExample === true));
    assert.ok(piFeed.catalogEvents.filter((e) => e.id.startsWith('evt-')).every((e) => e.isExample === true));
    markNotificationsRead([...piFeed.notifications.map((x) => x.id), ...piFeed.news.map((x) => x.id)]);
    const afterRead = buildNotificationsAndNewsFeed({ profile: 'PI', governanceRole: GOVERNANCE_ROLES.USER });
    assert.equal(afterRead.totalUnread, 0);
  });
});
