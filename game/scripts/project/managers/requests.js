/*
    Класс, отвечающий за запросы к серверу и обратно
    Две основные функции - получение списка лидеров и отправка результата
*/

import { sets, errorManager } from '../main.js';

export default class Requester {

    runtime = null;
    #config;
    #isRequested = false;

    constructor(runtime) {
        this.runtime = runtime;
    }

    // Инициализация
    async init() {
        this.#config = await this.runtime.assets.fetchJson("./files/config.json");
    }

    // Идет ли запрос
    is_requested() {
        return this.#isRequested;
    }

    // Сделать запрос
    async get_request(event, body = {}) {
        const url = this.#config.requests[event]["url"];

        let response = null;

        try {
            this.#isRequested = true;
            const responseJson = await fetch(url, {
                method: "POST",
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(body)
            });

            response = await responseJson.json();
        } catch(err) {
            errorManager.handle(`Не удалось сделать запрос к ${event}`, err);
            response = null;
        }

        this.#isRequested = false;
        return response;

    }

    // Получить таблицу лидеров
    async get_leaderboard() {
        const id = sets.get_id();
        const leaderboard = await this.get_request("leader-board", {id: id});

        return leaderboard;
    }

    // Добавить результат
    async add_result(info) {
        const id = sets.get_id();
        const res = await this.get_request("add-result", {id: id, ...info});

        return res;
    }
}