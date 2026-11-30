/**
 * Pure ESM Shim for EventEmitter3 to prevent Vite CommonJS interop issues
 */

export class EventEmitter {
  constructor() {
    this._events = Object.create(null);
    this._eventsCount = 0;
  }

  eventNames() {
    return Object.keys(this._events);
  }

  listeners(event) {
    const handlers = this._events[event];
    if (!handlers) return [];
    return Array.isArray(handlers) ? handlers.map(h => h.fn) : [handlers.fn];
  }

  listenerCount(event) {
    const handlers = this._events[event];
    if (!handlers) return 0;
    return Array.isArray(handlers) ? handlers.length : 1;
  }

  emit(event, ...args) {
    const handlers = this._events[event];
    if (!handlers) return false;
    if (typeof handlers.fn === 'function') {
      handlers.fn.apply(handlers.context, args);
      if (handlers.once) this.removeListener(event, handlers.fn, undefined, true);
    } else {
      const copy = handlers.slice();
      for (let i = 0; i < copy.length; i++) {
        copy[i].fn.apply(copy[i].context, args);
        if (copy[i].once) this.removeListener(event, copy[i].fn, undefined, true);
      }
    }
    return true;
  }

  on(event, fn, context) {
    return this.addListener(event, fn, context, false);
  }

  addListener(event, fn, context, once = false) {
    if (typeof fn !== 'function') throw new TypeError('The listener must be a function');
    const listener = { fn, context: context || this, once };
    if (!this._events[event]) {
      this._events[event] = listener;
      this._eventsCount++;
    } else if (Array.isArray(this._events[event])) {
      this._events[event].push(listener);
    } else {
      this._events[event] = [this._events[event], listener];
    }
    return this;
  }

  once(event, fn, context) {
    return this.addListener(event, fn, context, true);
  }

  removeListener(event, fn, context, once) {
    if (!this._events[event]) return this;
    if (!fn) {
      delete this._events[event];
      this._eventsCount--;
      return this;
    }
    const handlers = this._events[event];
    if (Array.isArray(handlers)) {
      const remaining = handlers.filter(h => {
        if (h.fn !== fn) return true;
        if (context && h.context !== context) return true;
        if (once && !h.once) return true;
        return false;
      });
      if (remaining.length === 0) {
        delete this._events[event];
        this._eventsCount--;
      } else if (remaining.length === 1) {
        this._events[event] = remaining[0];
      } else {
        this._events[event] = remaining;
      }
    } else {
      if (handlers.fn === fn && (!context || handlers.context === context) && (!once || handlers.once)) {
        delete this._events[event];
        this._eventsCount--;
      }
    }
    return this;
  }

  off(event, fn, context, once) {
    return this.removeListener(event, fn, context, once);
  }

  removeAllListeners(event) {
    if (event) {
      if (this._events[event]) {
        delete this._events[event];
        this._eventsCount--;
      }
    } else {
      this._events = Object.create(null);
      this._eventsCount = 0;
    }
    return this;
  }
}

EventEmitter.EventEmitter = EventEmitter;
export default EventEmitter;
