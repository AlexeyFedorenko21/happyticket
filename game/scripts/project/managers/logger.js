export default class Logger {
    // Собираем логи сюда
    #logs = [];

    constructor() {
        this.#logs = [];
        this.start_year();
        this.start_month();
    }

    // Начало года
    start_year() {
        this.#logs.push([]);
    }

    // Начало месяца
    start_month() {
        this.#logs[this.#logs.length-1].push([]);
    }

    // Добавить логи
    add_log(info = {type: "event", description: "описание"}) {
        const cy = this.#logs.length-1;
        const cm = this.#logs[cy].length-1;

        this.#logs[cy][cm].push(info);
    }

    // Вернуть логи
    get_logs() {
        return this.#logs;
    }
}