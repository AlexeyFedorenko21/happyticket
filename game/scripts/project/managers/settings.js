/*
    Главный класс, который определяет настройки, помогает определять шрифты, цвета
*/

import { errorManager, requester } from '../main.js';

export default class Settings {
    runtime = null;

    #id; // Уникальный id сессии игрока
    config;

    constructor(runtime) {
        this.runtime = runtime;
    }

     // Установить id сессии
    async #set_id() {
        const runtime = this.runtime;

        let id = await runtime.storage.getItem("unique-session-id-for-happy-ticket");

        if (id === null) {
            id = this.#do_id();

            try {
                await runtime.storage.setItem("unique-session-id-for-happy-ticket", id);
            } catch(err) {
                console.error(err)
                errorManager.handle(new Error(`Не удалось сохранить локально id, ошибка: ${err.message}`));
            }
        }

        this.#id = id; // Назначаем id-сессии
        console.log("Ваш уникальный id:", id);
    }

    // Фон 
    create_modal_background(layer) {
        const back = this.runtime.objects.color.createInstance(layer, 0, 0);
        back.colorRgb = this.get_color("blue");
        [back.width, back.height] = [1920, 1080];
        back.opacity = 0.54;
    }
    // Создать уникальный id
    #do_id() {
        const arr = window.crypto.getRandomValues(new Uint32Array(32));
        let id = `${Date.now()}`;
        arr.forEach(value => {
            id += `-${value.toString(16)}`;
        })
        return id;
    }

    // Получить id сессии
    get_id() {
        return this.#id;
    }

    // Идет ли запрос
    is_requested() {
        return requester.is_requested();
    }

    // Инициализация файлов
    async init() {
        await this.#set_id();
        this.config = await this.runtime.assets.fetchJson("./files/settings.json");
    }

    // Получить имя шрифта
    get_font(font) {
        const fonts = this.config["fonts"];
        if (!(font in fonts)) {
            console.warn(`отсутствует шрифт с именем ${font}`);
            return "";
        }
        return fonts[font];
    }

    // Получить цвет
    get_color(color) {
        const colors = this.config["colors"];
        if (!(color in colors)) {
            console.warn(`отсутствует цвет с именем ${color}`);
            return [0,0,0];
        }

        return colors[color].map(c => c/255);
    }
}