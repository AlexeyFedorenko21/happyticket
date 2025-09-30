import { create_hierarchy } from './utilities.js';
import Springs from './springs.js';
import { errorManager, transition } from '../main.js';

runOnStartup(async runtime => {
	// Тикаем кнопку
	runtime.addEventListener("tick", ()=> Button.Tick());
	// Нажимаем кнопку
	runtime.addEventListener("pointerdown", (e)=> Button.act("down", e));
	// Отпускаем кнопку
	runtime.addEventListener("pointerup", (e)=> Button.act("up", e));
	// Прерываем нажатие кнопки
	runtime.addEventListener("pointercancel", ()=> Button.act("cancel"));

    Button.runtime = runtime;
});

export default class Button {
    static buttons = new Map();

    static runtime = null;

    static get_scale() {
		return 2 / 3;
	}
	
	static get_frequency() {
		return 10;
	}
	
	static get_damping() {
		return 0.7;
	}
	
	// Тик
	static Tick() {
		for (const elem of Button.buttons.values()) {
			elem.tick();
		}
		return;
	}
	
	// Взаимодействие
	static act(action, e=null) {
		if (action === "cancel") {
			for (const elem of Button.buttons.values()) {
				elem.cancel();
			}
		} else {
			const {clientX, clientY} = e;
			for (const elem of Button.buttons.values()) {
				elem[action](clientX, clientY);
			}
		}
	}

    id = null;
	button = null;
	buttonMask = null;
    buttonText = null;
	state = "nonactive";
	
	isTap = false;
	isPressed = false;
	isActive = true;
	pressedTime = 0;

	// Типы кнопки
	type = {
		animation: false,
		spring: false
	}

    constructor(button, type = []) {
        this.button = button;
		this.create_mask();
		this.register(button);

		type.forEach(value=> {
			this.type[value] = true;
		});

		this.state = "nonactive";

        if (this.type["spring"]) {
			const springs = new Springs(button.runtime, 1, 0, 1, Button.get_frequency(), Button.get_damping());
			this.springs = springs;
		} 
    }

    get runtime() {
        return Button.runtime;
    }

    set runtime(value) {
        errorManager.handle(new Error(`Нельзя изменить runtime у кнопки c id ${this.id}`));
    }

    // тик
    tick() {
        if (!this.isActive) return;

        this.change();
		if (this.pressedTime > 0) {
			--this.pressedTime;
		} else {
			this.isPressed = false;
		}
    }

    // Создать активную маску
    create_mask() {
        const button = this.button;	
		const buttonMask = button.objectType.createInstance(button.layer.name, button.x, button.y);
		if (button.setAnimation !== undefined) {
            buttonMask.setAnimation(button.animationName);
		    buttonMask.animationFrame = button.animationFrame;
        }
		buttonMask.width = button.width;
		buttonMask.height = button.height;
		buttonMask.isVisible = false;
		this.buttonMask = buttonMask;
		create_hierarchy(button, buttonMask, {transformX: true, transformY: true})
		return;
    }

    // Регистрируем кнопку
    register(button) {
        const id = Symbol();
		Button.buttons.set(id, this);
		
		button.addEventListener("destroy", ()=> {
			Button.buttons.delete(id);
			this.buttonMask.destroy();
		});
		
		// Если нет коллбека при нажатии, делаем пустой
		if (!button.tapCallback) {
			button.tapCallback = () => {};
		}
		
		// Если нет коллбека на смене активности, делаем пустой
		if (!button.activityCallback) {
			button.activityCallback = ()=> {};
		}
		
		// Смена активности
		button.change_activity = (bool) => {
			this.change_activity(bool);
		}
		
		this.id = id;
		return;
    }

    // Поменять кнопку, сделать неактивной
    change_activity(bool) {
		this.isActive = bool;
		this.button.activityCallback(bool);
		if (!bool) { // Если кнопка отключена, сбрасываем параметры
			this.isTap = false;
			this.isPressed = false;
            this.state = "nonactive";
		}

        if (this.type["animation"]) {
            try {
                if (bool) {
                    this.button.animationFrame = 0;
                } else {
                    this.button.animationFrame = 3;
                }    
                if (this.buttonText !== null) {
                    this.buttonText.change_activity(bool);
                }            
            } catch(err) {
                errorManager.handle("ошибка с кнопкой", err);
            }
        }
	}

    // Получение корректной позиции
	correct(clientX, clientY) {
		const layer = this.buttonMask.layer;
		return layer.cssPxToLayer(clientX, clientY);
	}

    // Изменение кнопки при нажатии
    change() {
        const button = this.button;
		const buttonMask = this.buttonMask;
        const runtime = this.runtime;
		
		if (this.type["spring"]) {
			const springs = this.springs;

			const goalPosition = this.isTap ? Button.get_scale() : 1;
			springs.set_goal_position(goalPosition);	

			springs.tick(); // Тикаем спринг, чтобы поменялись данные

			const position = springs.get_position();
			button.width = buttonMask.width * position;
			button.height = buttonMask.height * position;
		} 
        if (this.type["animation"]) {
            if (this.state === "nonactive" || this.state === "hover") {
                const mouse = runtime.mouse;

                const mouseArr = mouse.getMousePosition(button.layer.name);

                if (button.containsPoint(...mouseArr)) {
                    button.animationFrame = 1;
                } else {
                    button.animationFrame = 0;
                }
            }
        }
    }

    // Нажатие
    down(clientX, clientY) {
		if (!transition.check_button(this.button.layer.name)) return; // Нельзя нажимать
		if (!this.isActive) return; // Кнопка не активна
		const [x, y] = this.correct(clientX, clientY);
		if (this.isPressed) return; // Не прошло еще время перезагрузки кнопки
		if (this.isTap) return; // Кнопка уже нажата
		try {
			if (this.buttonMask.containsPoint(x, y)) {
				this.isTap = true;
				this.state = "click";
                if (this.type["animation"]) {
                    this.button.animationFrame = 2;
                }
			}
		} catch(e) {
			errorManager.handle("ошибка с кнопкой", e);
		}
	}

    // Отпустили кнопку
	up(clientX, clientY) {
		const [x, y] = this.correct(clientX, clientY);
		if (!this.isActive) return; // Кнопка не активна
		if (!this.isTap) return; // Кнопка не была нажата
		try {
			this.isTap = false;
			this.state = "nonactive";
                if (this.type["animation"]) {
                    this.button.animationFrame = 0;
                }
			if (this.buttonMask.containsPoint(x, y)) {
				this.isPressed = true;
				this.pressedTime = 8;
				this.button.tapCallback();
                if (this.type["animation"]) {
                    this.button.animationFrame = 1;
                }
			} 
		} catch(e) {
            errorManager.handle("ошибка с кнопкой", e);
		}
	}

    // Прервали нажатие кнопки
	cancel() {
		this.isTap = false;
		this.state = "nonactive";
	}
}