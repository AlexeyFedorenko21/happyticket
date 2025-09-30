import ErrorManager from './managers/errorManager.js';
import Settings from './managers/settings.js';
import Transition from "./managers/transitions.js";
import Requester from './managers/requests.js';

export let errorManager = null;
export let transition = null;

export let sets = null;
export let requester = null;

runOnStartup(async runtime => {

	runtime.addEventListener("beforeprojectstart", () => OnBeforeProjectStart(runtime));

	// Инициализируем все системные менеджеры
	errorManager = new ErrorManager();

	requester = new Requester(runtime);
	await requester.init();

	sets = new Settings(runtime);
	await sets.init();

	transition = new Transition(runtime);
});

async function OnBeforeProjectStart(runtime) {
	
	runtime.addEventListener("tick", () => Tick(runtime));
	
	transition.main("general")
}

function Tick() {
	for (const [id, callback] of tick_listeners.entries()) {
		try {
			callback();
		} catch(e) {
			delete_ticker(id);
			errorManager.handle("Ошибка при вызове тиковой функции", e);
		}
	}
}

// Map для всех тиковых событий
const tick_listeners = new Map();

// Добавить тиковую функцию, привязанную к какому-то объекту
export function add_ticker(instance, callback) {
	const id = Symbol();
	tick_listeners.set(id, callback);
	
	if (instance !== null) {
		instance.addEventListener("destroy", ()=> tick_listeners.delete(id))
	}

	return id;
}

// Убрать тиковую функцию, привязанную к объекту
export function delete_ticker(id) {
	tick_listeners.delete(id);
	return;
}