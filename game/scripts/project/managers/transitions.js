import { errorManager, add_ticker, delete_ticker, sets } from '../main.js';
import { general } from '../game/general.js';
import { mainScreen, ncEvent, cEvent, rEvent, endGame, message, finance } from '../game/game.js';
import { leaderboard } from '../game/leaderboard.js';

export default class Transition {
	runtime;
	layers = {
		main: [],
		modal: []
	};

    _state = "main"; // Состояние игры

    get state() {
        return this._state;
    }

    set state(value) {
        errorManager.handle(new Error("нельзя переназначать state у transition"))
    }


	_level = ""; // Какой главный экран

    get level() {
        return this._level;
    }

    set level(value) {
        errorManager.handle(new Error("нельзя переназначать level у transition"))
    }

	_isTransition = false; // Идет ли переход

    is_transition() {
        return this._isTransition;
    }

    _isModalTransition = false; // Идет ли модальный переход
	
	// Идет ли сейчас модальный переход
	is_modal_transition() {
		return this._isModalTransition;
	}

	constructor(runtime) {
		this.runtime = runtime;
	}

    // Создаем слои для главного
	create_main_layers(name) {
		const runtime = this.runtime;
		
		let start; // Слой, с которого начинаем создавать
		
		if (this.layers.main.length === 0) {
			start = runtime.layout.getLayer("background");
		} else {
			start = runtime.layout.getLayer(this.layers.main[this.layers.main.length-1]["to"]);
		}
	
		const layers = ["b", 'm', "to", "t"];
		
		const newLayer = {name: name};
		
		// Возвращаем
		const layersName = [];
		
		for (let i = 0; i < layers.length; i++) {
			const layer = layers[i];
			
			const layerName = `dynamic ${layer} ${name}`;
			
			if (runtime.layout.getLayer(layerName) !== null) {
				layersName.forEach(elem => {
					runtime.layout.removeLayer(runtime.layout.getLayer(elem));
				});
				return this.create_main_layers(`${name}_1`);
			}
			
			layersName.push(layerName);
			
			runtime.layout.addLayer(layerName, start, "above");
			
			newLayer[layer] = layerName;
			
			start = runtime.layout.getLayer(layerName);
			
			if (layer !== "m") {
				start.parallaxX = 0;
				start.parallaxY = 0;
			}
			if (layer === "to") {
				start.isForceOwnTexture = true;
			}
			start.opacity = 0;
		}
	
		this.layers.main.push(newLayer);
		
		return layersName;
	}

    // Создаем модальные слои
	create_modal_layers(name) {
		const runtime = this.runtime;
		
		let start; // Слой, с которого начинаем создавать
		
		if (this.layers.modal.length === 0) {
			start = runtime.layout.getLayer("modal");
		} else {
			start = runtime.layout.getLayer(this.layers.modal[this.layers.modal.length-1]["tmo"]);
		}
	
		const layers = ["tm", "tmo"];
		
		const newLayer = {name: name};
		
		// Возвращаем
		const layersName = [];
		
		for (let i = 0; i < layers.length; i++) {
			const layer = layers[i];
			
			const layerName = `dynamic ${layer} ${name}`;
			
			if (runtime.layout.getLayer(layerName) !== null) {
				layersName.forEach(elem => {
					runtime.layout.removeLayer(runtime.layout.getLayer(elem));
				});
				return this.create_modal_layers(`${name}_1`);
			}
			
			layersName.push(layerName);
			
			runtime.layout.addLayer(layerName, start, "above");
			
			newLayer[layer] = layerName;
			
			start = runtime.layout.getLayer(layerName);
			
			start.parallaxX = 0;
			start.parallaxY = 0;
			
			if (layer === "tmo") {
				start.isForceOwnTexture = true;
			}
			
			start.opacity = 0;			
		}
		
		this.layers.modal.push(newLayer);
		
		return layersName;
	}

    // Удаление всех нужных динамических слоев
	delete_layers(oldLayer) {
		const runtime = this.runtime;
		for (const key in oldLayer) {
			if (key === "name") continue;
			runtime.layout.removeLayer(runtime.layout.getLayer(oldLayer[key]));
		}
		return;
	}

    // Удалить главные слои
    clear_main_layers() {
        return this.delete_layers(this.layers.main.shift());
    }

    // Затемнение и проявление, плавность перехода
	async fade(layerNames, opacity, time = 0) {
		const runtime = this.runtime;
	
		const layers = []; 
		
		// Получили слои
		layerNames.forEach(layerName => {
			layers.push(runtime.layout.getLayer(layerName));
		});
		
		if (time === 0) {
			layers.forEach(layer => {
				layer.opacity = opacity;
			});
			return Promise.resolve();
		}
		
		return new Promise((resolve, reject) => {
			let startOpacity = layers[0].opacity;
			
			const dO = (opacity - startOpacity)/(time*1000);
			
			const id = add_ticker(null, ()=> {
				const dOdt = dO*runtime.dt*1000;
				startOpacity += dOdt;
				layers.forEach(layer=> {
					layer.opacity = startOpacity;
				})
				
				if (startOpacity + dOdt > 1 || startOpacity + dOdt < 0) {
					layers.forEach(layer=> {
						layer.opacity = opacity;
					})
					delete_ticker(id);
					resolve();
				}
			})
		})
	}

    // Проверка кнопки на принадлежность верхнему уровню слоев
	check_button(layerName) {
		if (layerName === "background" && this.level === "game main" && this.state !== "modal") return true;
		if (sets.is_requested() || this._isTransition || this._isModalTransition) return false; // Идет переход
		const type = layerName.includes("tm") || layerName.includes("tmo") ? "modal" : "main";

		if (this._state !== type) {
			return false;  
		}
		
		for (let i = 0; i < this.layers[type].length; i++) {
			for (const key in this.layers[type][i]) {
				if (key === "name") continue;
				if (this.layers[type][i][key] === layerName) {
					return i === this.layers[type].length - 1;
                    
				}
			}
		}
	}

    // Получить слой для фона
	get_layer_for_background(state) {
		let needState = state;
		if (needState !== "main" && needState !== "modal") {
			console.warn("Неверное значение состояния, определение автоматическое");
			needState = this._state;
		}
		try {
			const topLayer = this.layers[needState][this.layers[needState].length-1];
			if (needState === "main") {
				return topLayer["b"];
			}
			return topLayer["tm"];
		} catch(e) {
			errorManager.handle("Неверное состояние в transition или слои отсутствуют", e);
		}
	}

	// Постепенно затемнить старые слои, если есть
	async hide_old_layers(opacity = 0, time = 0) {
		if (this.layers.main.length > 1) {
			const old = this.layers.main[0];
			const oldLayers = [];
			for (const name in old) {
				if (name === "name") continue;
				oldLayers.push(old[name]);
			}
				
			await this.fade(oldLayers, opacity, time);
		}
	}
	
    // Главные переходы
	async main(name, opts = {}) {	
		const runtime = this.runtime;
		
		const layers = this.create_main_layers(name);
		
		let previousName = "";
		
		if (this.layers.main.length > 1) {
			previousName = this.layers.main[0]["name"];
			previousName = previousName.replace(/[_1]/gm, "");
		}
		
		try {
			const levels = {
				"general" : ()=> general.create_window(layers),
				"leaderboard" : async ()=> await leaderboard.create_window(layers),
				"game main" : async ()=> await mainScreen.create_window(layers)
			}; // Заготовка под переходы
			this._level = "";
			this._isTransition = true; // Начали переход
			await levels[name]();
            if (name !== previousName) {
				this.hide_old_layers(0, 0.2);
				await this.fade(layers, 1, 0.2);
			} else {
				await this.fade(layers, 1, 0);
				this.hide_old_layers(0, 0);
			}

			if (this.layers.main.length > 1) {
				this.clear_main_layers()
			}	
			this._level = name; // Текущий уровень главного экрана
			this._isTransition = false; // Переход закончен
		} catch(e) {
			this._isTransition = false; // Переход закончен
			errorManager.handle("Неверный переход или ошибка в переходе", e);
		}
		
	}

    // Модальные переходы
	async modal(name, opts) {
		this._state = "modal";
		
		const runtime = this.runtime;
		const layers = this.create_modal_layers(name);
		
		try {
			const levels = {
				"news": async ()=> await ncEvent.create_window(layers, opts),
				"choice" : async()=> await cEvent.create_window(layers, opts),
				"w/t choice" : async()=> await rEvent.create_window(layers, opts),
				"end game" : async()=> await endGame.create_window(layers, opts),
				"message" : async()=> await message.create_window(layers, opts),
				"finance" : async()=> await finance.create_window(layers)
			}; // Заготовка под переходы
			
			this._isModalTransition = true; // Начали модальный переход
			await levels[name]();
            await this.fade(layers, 1, 0.2);
			this._isModalTransition = false; // Закончили модальный переход
		} catch(e) {
			this._isModalTransition = false; // Закончили модальный переход
            if (this.layers.modal.length === 1) {
                this.delete_layers(this.layers.modal.pop());
                this._state = "main";
            }
			errorManager.handle("Неверный модальный переход или ошибка в переходе", e);
		}
	}

    // Удаляем последний (верхний)
	async modal_back() {
		if (this.layers.modal.length === 0) {
			return console.warn("Удаление модального слоя, которого нет");
		}
		
		const oldLayer = this.layers.modal.pop();
		
		const layers = [];
		
		for (const key in oldLayer) {
			if (key === "name") continue;
			layers.push(oldLayer[key]);
		}

		this.delete_layers(oldLayer);
		
		if (this.layers.modal.length === 0) {
			this._state = "main";
		}
		
		return;
	}

    // Удаляем первый (самый нижний)
	async modal_reverse_back(fade=true) {
		if (this.layers.modal.length === 0) {
			return console.warn("Удаление модального слоя, которого нет");
		}
		
		const oldLayer = this.layers.modal.shift();
		
		const layers = [];
		
		for (const key in oldLayer) {
			if (key === "name") continue;
			layers.push(oldLayer[key]);
		}

        if (fade) {
			await this.fade(layers, 0, 0.2);
		}

		this.delete_layers(oldLayer);
		
		if (this.layers.modal.length === 0) {
			this._state = "main";
		}
		
		return;
	}

    // Удаляем все модальные асинхронно (снизу вверх)
	async modal_clear() {	
		while (this.layers.modal.length !== 0) {
			if (this.layers.modal.length === 1) {
				await this.modal_reverse_back(true);
			} else {
				this.modal_reverse_back(false);
			}
			
		}
	}
}