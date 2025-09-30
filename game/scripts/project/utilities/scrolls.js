import { clamp, lerp_dt } from '../utilities/utilities.js';
import { transition } from '../main.js';

runOnStartup(async runtime => {
	// Тикаем скролл
	runtime.addEventListener("tick", ()=> Scroll.Tick());
	// Нажимаем на скролл
	runtime.addEventListener("pointerdown", (e)=> Scroll.act("down", e));
	// Отпускаем скролл
	runtime.addEventListener("pointerup", (e)=> Scroll.act("up", e));
	// Прерываем нажатие скролла
	runtime.addEventListener("pointercancel", ()=> Scroll.act("cancel"));
	// Движение поинтера
	runtime.addEventListener("pointermove", (e)=> Scroll.act("move", e));
	// Движение колесика
	runtime.addEventListener("wheel", (e)=> Scroll.act("wheel", e));
});

export default class Scroll {
	static scrolls = new Map();
	
	// Взаимодействие
	static act(action, e) {
		if (action === "cancel") {
			for (const elem of Scroll.scrolls.values()) {
				elem.cancel();
			}
		} else {
			for (const elem of Scroll.scrolls.values()) {
				elem[action](e);
			}
		}
	}
	
	// Тик
	static Tick() {
		for (const elem of Scroll.scrolls.values()) {
			elem.tick();
		}
		return;
	}
	
	#id;
	
	constructor(opts) {
		const {runtime, layer, axis, screenSize, round=0, b_wheel=false} = opts;
		
		this.runtime = runtime;
		this.screenSize = screenSize;
		this.scrollValue = 0;
		this.current = 0;
		this.speed = 0;
		this.limit = 0;
		this.round = round;
		this.b_scroll = false;
		this.pointerValue = 0;
		this.b_enabled = true;
		this.pointerId = null;
		
		this.layer = layer;
		this.axis = axis;
		this.b_wheel = b_wheel;
		
		this.restricts = {
			enabled: false,
			field: null,
			axis: "y"
		}
		
		this.permissions = {
			enabled: false,
			field: null,
			axis: "y"
		}
		
		const id = Symbol();
		Scroll.scrolls.set(id, this);
		
		this.#id = id;
		return;	
	}
	
	// Удаляем
	destroy() {
		Scroll.scrolls.delete(this.#id);
	}
	
	// Проверяем слой
	check_layer() {
		const name = this.layer.name;
		const names = ["background", "modal", "top"];
		if (!transition.check_button(name) && !names.includes(name)) {
			this.cancel();
			return true;
		}
		return false;
	}
	
	// Тик
	tick() {
		if (this.b_scroll) {
			this.speed = this.pointerValue - this.current;
			this._drag();
		} else {
			const a = clamp(this.scrollValue, Math.max(this.limit - this.screenSize, 0) * -1, 0);
			
			const round = this.round;
			
			const end = round === 0 ? a : Math.round(a / round) * round;
			
			const dt = this.runtime.dt;
			
			const SPEED1 = 0.00001;
			const SPEED2 = 0.00001;
			
			this.scrollValue = lerp_dt(this.scrollValue, end, SPEED1, dt);
			
			this.speed = lerp_dt(this.speed, 0, SPEED2, dt);
		}
		
		this.scrollValue += this.speed;
		return;
	}
	
	// Движение
	move(e) {
		if (e.pointerId !== this.pointerId) return;
		if (this.check_layer()) return;
		this._set_pointervalue(e, this.layer, this.axis);
		return;
	}
	
	// Установить ограничения
	set_restricts(bool, field = null) {
		this.restricts.enabled = bool;
		this.restricts.field = field;
	}
	
	// Ограничение на тап для скролла (где нельзя)
	check_restricts(e) {
		if (!this.restricts.enabled) return false;
		
		const [x, y] = this.layer.cssPxToLayer(e.clientX, e.clientY);
		
		const field = this.restricts.field.getBoundingBox();
		
		try {
			if (this.restricts.axis === "y") {
				return (x >= field.left && x <= field.right)
			}
		} catch(e) {
			return true;
		}
	}
	
	set_permissions(bool, field = null) {
		this.permissions.enabled = bool;
		this.permissions.field = field;
	}
	
	// Ограничение на тап для скролла (где можно)
	check_permissions(e) {
		if (!this.permissions.enabled) return false;
		
		const [x, y] = this.layer.cssPxToLayer(e.clientX, e.clientY);
		
		const field = this.permissions.field.getBoundingBox();
		
		try {
			if (this.restricts.axis === "y") {
				return !(x >= field.left && x <= field.right)
			}
		} catch(e) {
			return true;
		}
	}
	
	// Нажали
	down(e) {
		if (!this.b_enabled) return;
		if (this.pointerId !== null) return;
		if (this.check_layer()) return;
		
		if (this.check_restricts(e)) return;
		
		if (this.check_permissions(e)) return;
		
		this.pointerId = e.pointerId;
			
		this._set_pointervalue(e, this.layer, this.axis);
			
		this._drag();
		return;
	}
	
	// Отпустили
	up(e) {
		if (this.check_layer()) return;
		if (e.pointerId !== this.pointerId) return;
		// Сбрасываем id 
		this.pointerId = null;
		// Сбрасываем скролл
		this.b_scroll = false;
		return;
	}
	
	// Прервали взаимодействие
	cancel() {
		// Сбрасываем id 
		this.pointerId = null;
		// Сбрасываем скролл
		this.b_scroll = false;
		return;
	}
	
	// Кручение колесика
	wheel(e) {
		if (this.check_layer()) return;
		if (this.b_wheel) {
			this.speed -= e.deltaY;
		}
		return;
	}
	
	// Установить лимит
	set_limit(val) {
		this.limit = val;
	}
	
	// Получить лимит
	get_limit() {
		return this.limit;
	}
	
	// Установить лимит или максимум
	set_limit_or_maximum(val) {
		if (val > this.limit) this.set_limit(val);
	}
	
	// Установить размер экрана
	set_screen_size(screenSize) {
		this.screenSize = screenSize;
	}
	
	// Получить размер экрана
	get_screen_size() {
		return this.screenSize;
	}
	
	// Установить активность скролла
	set_enabled(b_state) {
		this.b_enabled = b_state;
	}
	
	get_scroll() {
		return this.scrollValue;
	}
	
	move_to_bottom() {
		this.scrollValue = this.limit;
	}
	
	move_to_top() {
		this.scrollValue = -this.limit;
	}

	set_scroll(val) {
		this.scrollValue = val;
	}
	
	_set_pointervalue(e, layer, axis) {
		const axisValue = {
			"x": 0,
			"y": 1,
		}[axis];
		
		this.pointerValue = layer.cssPxToLayer(e.clientX, e.clientY)[axisValue];
	}
	
	_drag() {
		this.current = this.pointerValue;
		this.b_scroll = true;
	}
}
	