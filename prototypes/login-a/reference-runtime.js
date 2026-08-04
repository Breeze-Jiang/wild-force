export function createReferenceRuntimeController(iframe) {
  let lifecycleState = 'idle';
  let installedDocument = null;
  let hiddenDescriptor = null;
  let visibilityDescriptor = null;
  let ownHiddenDescriptor = null;
  let ownVisibilityDescriptor = null;
  let forcedSuspended = false;
  let destroyed = false;

  function findNativeDescriptor(prototype, property) {
    let current = prototype;
    while (current) {
      const descriptor = Object.getOwnPropertyDescriptor(current, property);
      if (descriptor) return descriptor;
      current = Object.getPrototypeOf(current);
    }
    return null;
  }

  function restoreOwnProperty(doc, property, descriptor) {
    if (descriptor) Object.defineProperty(doc, property, descriptor);
    else delete doc[property];
  }

  function clearInstalledDocument() {
    const doc = installedDocument;
    if (!doc) return;

    try {
      restoreOwnProperty(doc, 'hidden', ownHiddenDescriptor);
      restoreOwnProperty(doc, 'visibilityState', ownVisibilityDescriptor);
      delete doc.documentElement?.dataset.wildForceLifecycle;
    } catch {
      // A navigated or discarded iframe may no longer expose its previous realm.
    }

    installedDocument = null;
    hiddenDescriptor = null;
    visibilityDescriptor = null;
    ownHiddenDescriptor = null;
    ownVisibilityDescriptor = null;
    forcedSuspended = false;
  }

  function install() {
    if (destroyed) return false;

    try {
      const doc = iframe?.contentDocument;
      const DocumentConstructor = doc?.defaultView?.Document;
      if (!doc || !doc.documentElement || !DocumentConstructor) {
        lifecycleState = 'unavailable';
        return false;
      }
      if (doc === installedDocument) return true;

      clearInstalledDocument();
      installedDocument = doc;
      ownHiddenDescriptor = Object.getOwnPropertyDescriptor(doc, 'hidden');
      ownVisibilityDescriptor = Object.getOwnPropertyDescriptor(doc, 'visibilityState');
      hiddenDescriptor = findNativeDescriptor(DocumentConstructor.prototype, 'hidden');
      visibilityDescriptor = findNativeDescriptor(DocumentConstructor.prototype, 'visibilityState');
      if (typeof hiddenDescriptor?.get !== 'function' || typeof visibilityDescriptor?.get !== 'function') {
        throw new Error('Document visibility getters are unavailable.');
      }

      Object.defineProperty(doc, 'hidden', {
        configurable: true,
        enumerable: hiddenDescriptor.enumerable,
        get() {
          return forcedSuspended || Boolean(hiddenDescriptor.get.call(doc));
        },
      });
      Object.defineProperty(doc, 'visibilityState', {
        configurable: true,
        enumerable: visibilityDescriptor.enumerable,
        get() {
          if (forcedSuspended || hiddenDescriptor.get.call(doc)) return 'hidden';
          return visibilityDescriptor.get.call(doc);
        },
      });

      doc.documentElement.dataset.wildForceLifecycle = 'active';
      lifecycleState = 'active';
      return true;
    } catch (error) {
      clearInstalledDocument();
      lifecycleState = 'unavailable';
      console.info('野性力量参考场景无法安装冻结控制，使用单场景降级。', error);
      return false;
    }
  }

  function dispatchVisibilityChange(doc) {
    const EventConstructor = doc.defaultView?.Event;
    if (EventConstructor) {
      doc.dispatchEvent(new EventConstructor('visibilitychange'));
      return;
    }
    const event = doc.createEvent('Event');
    event.initEvent('visibilitychange', false, false);
    doc.dispatchEvent(event);
  }

  function setSuspended(nextSuspended) {
    if (destroyed || (!installedDocument && !install())) return false;
    if (forcedSuspended === nextSuspended) return true;

    const doc = installedDocument;
    const previousSuspended = forcedSuspended;
    forcedSuspended = nextSuspended;
    lifecycleState = nextSuspended ? 'suspended' : 'active';
    doc.documentElement.dataset.wildForceLifecycle = lifecycleState;

    try {
      dispatchVisibilityChange(doc);
      return true;
    } catch (error) {
      forcedSuspended = previousSuspended;
      lifecycleState = previousSuspended ? 'suspended' : 'active';
      doc.documentElement.dataset.wildForceLifecycle = lifecycleState;
      console.info('野性力量参考场景生命周期切换失败，使用单场景降级。', error);
      return false;
    }
  }

  function suspend() {
    return setSuspended(true);
  }

  function resume() {
    return setSuspended(false);
  }

  function destroy() {
    if (destroyed) return;
    clearInstalledDocument();
    destroyed = true;
    lifecycleState = 'destroyed';
  }

  return {
    install,
    suspend,
    resume,
    destroy,
    get state() {
      return lifecycleState;
    },
  };
}
