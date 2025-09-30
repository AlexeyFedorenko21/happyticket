/*
    Здесь все, что связано с игрой
*/

import { transition, add_ticker, sets, delete_ticker } from '../main.js';
import Logger from '../managers/logger.js';
import Button from '../utilities/buttons.js';
import Scroll from '../utilities/scrolls.js';
import { attach_to_object, create_hierarchy } from '../utilities/utilities.js';
import { game } from './general.js';
import gEvents from './events.js';

export let mainScreen = null;
export let ncEvent = null;
export let cEvent = null;
export let rEvent = null;
export let endGame = null;
export let message = null;
export let finance = null;

runOnStartup(async runtime => {
    mainScreen = new MainScreen(runtime);
    ncEvent = new NCEvent(runtime);
    cEvent = new CEvent(runtime);
    rEvent = new REvent(runtime);
    endGame = new EndGame(runtime);
    message = new Message(runtime);
    finance = new Finance(runtime);
});

// Игра
export class Game extends EventTarget {
    runtime = null;
    layers = [];

    #logger; // Логирование ходов игрока
    #year;
    #moves;
    
    #sTime; // Начало партии

    #created_map = false; // Создана ли карта
    #map = []; // Карта
    #frame = {
        inst: null,
        pos: [-1, -1]
    }
    #objects = []; // Объекты на других слоях, которые нужно удалить при уходе

    #researching= []; // Исследующиеся
    #builing = []; // Строящиеся 

    // Лимиты по строительству
    #check_limit_b() {
        const p = this.get_people();
        const aday = p <= 33 ? 1 : 0;
        const limit = p >= 66 ? 2 : 1;
        return [limit, aday];
    }

    // Финансовое
    #finance = {
        credits: [], // {moves: n, sum: n, id: n, orsum: n, procent: num}
        vklads: []
    }

    get_vklads() {
        return this.#finance["vklads"];
    }

    get_credits() {
        return this.#finance["credits"];
    }

    // Посчитать опции по кредиту
    make_credit() {
        const sum = this.get_all_incomes() * 12; // Доход за год
        const p = this.get_special_c("procent") + 2;
        return Math.floor((sum/(1+p/100))/1000)*1000;
    }

    // посчитать вклад
    make_vklad() {
        return Math.floor(this.#money/1000)*1000;
    }

    #numberCredit = 0;
    #numberVklad = 0;

    // Добавить вклад
    add_vklad(v) {
        this.#money -= v;
        this.#finance.vklads.push({
            id: ++this.#numberVklad, moves: 12, sum: v
        });
    }

    // Добавить кредит
    add_credit(v) {
        this.#money += v;
        this.#finance.credits.push({
            id: ++this.#numberCredit, moves: 12, sum: v/12
        })
    }

    // Расчет финансовых организаций
    async #get_finance() {
        for (let i = 0; i < this.#finance.credits.length; i++) {
            this.#money -= this.#finance.credits[i].sum;
            --this.#finance.credits[i].moves;
            if (this.#finance.credits[i].moves <= 0) {
                await transition.modal("message", {titleText: "Вы погасили кредит", description: `Кредит №${this.#finance.credits[i].id} закрыт, все обязательства Вами выполнены`});
                this.#finance.credits[i] = null;
            }
        }

        this.#finance.credits = this.#finance.credits.filter(elem => elem !== null);

        for (let i = 0; i < this.#finance.vklads.length; i++) {
            --this.#finance.vklads[i].moves;
            if (this.#finance.vklads[i].moves <= 0) {
                await transition.modal("message", {titleText: "Срок вклада закончился", description: `Срок действия вклада №${this.#finance.vklads[i].id} закончился, Вы можете его закрыть\nи получить свои денежные средства`});
                this.#money += this.#finance.vklads[i].sum;
                this.#finance.vklads[i] = null;
            }
        }
        this.#finance.vklads = this.#finance.vklads.filter(elem => elem !== null);
    }

    #money = 20000;

    // Условия
    #condition = {
        research: 1000, // Стоимость исследования
        cost: 2000, // Базовая стоимость строительства
        tax: 15, // Налог
        procent: 10, // Ставка цб
        c_g: 600,
        c_k: 800,
        c_kl: 1200,
        c_l: 1300,
        rail: 200,
        p_cost: 10
    }

    // Посчитать налоги или ставку ЦБ
    get_special_c(type) {
        return Math.round((this.get_cvalue(type))*10)/10;
    }

    // Получить значение из condition
    get_cvalue(type) {
        return this.#condition[`${type}`] + this.#correct_value("condition", `${type}`);
    }

    // Получить значение из states
    get_svalue(type) {
        return this.#states[type] + this.#correct_value("states", type);
    }

    // Триггеры
    #triggers = {
        strikes: false, // Забастовки
        break_coal_mine: false, // Обрушение угольной шахты
    }

    #once_triggers = {
        strikes: false, // Забастовки
    }

    // Изменения
    #changes = {
        states: {},
        condition: {}
    }

    #states = {
        people: 50,
        rail: 0,
        coal: 10000,
        l: 1,
        g: 2,
        k: 1,
        kl: 0,
        m_l : 0,
        m_k : 50,
        m_kl: 100,
        m_g: 60
    }

    buy_train(type) {
        const price = this.get_cvalue(`c_${type}`);

        if (this.#money - price >= 0) {
            this.#money -= price;
            ++this.#states[type];
        } else {
            transition.modal("message");
        }
    }

    // Получить количество вагонов
    get_train(type) {
        return this.#states[type];
    }

    // Получить стоимость вагонов
    get_c_train(type) {
        return this.#condition[`c_${type}`] + this.#correct_value("condition", `c_${type}`);
    }

    // Сколько угля
    get_coal() {
        return this.#states.coal.toLocaleString("ru-RU").replace(/,/g, " ") + " кг";
    }

    // Сколько жд полотна
    get_rail() {
        return `Количество пролетов: ${this.#states["rail"]}`;
    }

    // Сколько людей
    get_people() {
        return this.#states.people + this.#correct_value("states", "people");
    }

    // Доходы
    #incomes = [
    ];

    // Посчитать общий доход
    get_all_incomes() {
       return (1-this.get_special_c("tax")/100) * this.#incomes.reduce((accumulator, current) => {
            return accumulator + current.money;
        }, 0);
    }

    // Все доходы
    get_list_incomes() {
        return this.#incomes;
    }

    // Все расходы
    get_list_costs() {
        const c = this.get_credits();
        const cm = c.reduce((accumulator, current) => {
            return accumulator + current.sum;
        }, 0);
        return [{money: this.#check_people_cost(), title: "Фонд зарплат"}, {money: Math.floor(cm/10)*10, title: "Платежи по кредитам"}, ...this.#costs];
    }

    // Проверка доходов
    #check_incomes() {
        for (let i = 0; i < this.#incomes.length; i++) {
            if (this.#incomes[i].moves !== -100) {
                --this.#incomes[i].moves;

                if (this.#incomes[i].moves <= 0) {
                    this.#incomes[i] = null;
                }
            }
        }

        this.#incomes = this.#incomes.filter(elem => elem !== null);

        this.#incomes.forEach(state => {
            this.#money += state["money"];
        });
    }

    // Расходы
    #costs = [

    ];

    async end_game(type) {
        this.clear_objects();
        const dir = type === "good" ? "leaderboard" : "general";
        await transition.main(dir);
    }

    // Проверка расходов
    #check_costs() {
        for (let i = 0; i < this.#costs.length; i++) {
            if (this.#costs[i].moves !== -100) {
                -- this.#costs[i].moves;

                if (this.#costs[i].moves <= 0) {
                    this.#costs[i] = null;
                }
            }
        }

        this.#costs = this.#costs.filter(elem => elem !== null);

        this.#money -= this.#check_people_cost();

        this.#costs.forEach(state => {
            this.#money -= state["money"];
        });
    }

    // Расходы на сотрудников
    #check_people_cost() {
        const p = this.#states["people"] + this.#correct_value("states", "people");
        const p_cost = this.#condition["p_cost"] + this.#correct_value("condition", "p_cost");
        console.log(p, p_cost, p*p_cost);
        return p*p_cost;
    }

    // Получить деньги
    get_money() {
        return Math.round(this.#money);
    }

    ri = [];

    delete_icon_r() {
        this.ri.forEach(icon => icon.destroy());
        this.ri = [];
    }

    set_icon_r(i, j) {
        const runtime = this.runtime;
        const tile = this.#map[i][j].tile;

        const icon = runtime.objects.bar.createInstance("background", tile.x, tile.y);
        icon.setAnimation("research");

        create_hierarchy(tile, icon);

        this.ri.push(icon);
    }

    // Добавить в исследуемые
    set_research(i, j) {
        if (this.#money > this.#condition.research) {
            if (this.#researching.length === 0) {
                this.#researching.push([i,j]);
                this.#money -= this.#condition.research;
                this.show_info(i, j);
                this.set_icon_r(i, j);
            } else {
                transition.modal("message", {textTitle: "Мы не можем исследовать", description: "В этом ходу мы уже выбрали территорию для исследования\nДождитесь следующего хода"});
            }
        } else {
            return transition.modal("message");
        }
        
    }

    // Проверка, исследуется ли территория
    get_research(i, j) {
        for (let k = 0; k < this.#researching.length; k++) {
            const pos = this.#researching[k];
            if (pos[0] === i && pos[1] === j) return true;
        }
        return false;
    }

    constructor(runtime) {
        super();
        this.runtime = runtime;  

        this.addEventListener("end-game", ()=> {
            this.clear_objects();
        });

        this.init();
    }

    // Инициализируем и обновляем все нужные объекты
    async init() {
        // Обновляем состояния
        this.create_states();
        // Обновляем состояния главного экрана
        mainScreen.refresh();
        // Инициализируем тайлы
        await Tile.init(this.runtime);
        // Инициализируем события
        await gEvents.init(this.runtime);
        // Создаем карту
        await this.create_map();
        // Начинаем игру
        await transition.main("game main");
    }

    // Важные переменные
    create_states() {
        this.#logger = new Logger(); 
        this.#sTime = Date.now();
        this.#year = 1;
        this.#moves = 1;
        this.#researching = [];
        this.#builing = [];
    }

    // Создание карты
    async create_map() {
        if (this.#created_map) return;

        const runtime = this.runtime;

		const scroll = new Scroll({
			runtime,
			layer: runtime.layout.getLayer("background"),
			axis: "y",
			screenSize: 830,
			b_wheel: true,
		});

        const units = [];

        const back = runtime.objects.color.createInstance("background", 0, 0);
        [back.width, back.height] = [1920, 1080];
        back.colorRgb = sets.get_color("beige");

        this.#objects.push(back);

        const top = runtime.objects.map.createInstance("top", 640, 102);
        top.setAnimation("main");
        this.#objects.push(top);

        scroll.set_restricts(true, back);

        for (let i = 3; i >= 0; i--) {
            let y = 881 - 294*(3-i);
            let firstTile = null;
            this.#map.unshift([]);
            for (let j = 0; j < 4; j++) {
                let x = 199 + 294*j;

                const tileInfo = new Tile(runtime, x, y, i, j);
                const { tile } = tileInfo;
                this.#objects.push(tile);

                const dtl = runtime.objects.map.createInstance("background", tile.getBoundingBox().left + (j === 0 ? 2 : 0), tile.y);
                dtl.setAnimation("dotted");
                create_hierarchy(tile, dtl);

                const dtb = runtime.objects.map.createInstance("background", tile.x, tile.getBoundingBox().bottom);
                dtb.setAnimation("dotted");
                dtb.angle = Math.PI/2;
                create_hierarchy(tile, dtb);

                if (j === 3) {
                    const dtr = runtime.objects.map.createInstance("background", tile.getBoundingBox().right, tile.y);
                    dtr.setAnimation("dotted");
                    create_hierarchy(tile, dtr);
                }

                if (i === 0) {
                    const dtt = runtime.objects.map.createInstance("background", tile.x, tile.getBoundingBox().top);
                    dtt.setAnimation("dotted");
                    dtt.angle = Math.PI/2;
                    create_hierarchy(tile, dtt);
                }

                if (j === 0) {
                    firstTile = tile;
                    tile.set_bottom = () => {
			            const panelBBox1 = tile.getBoundingBox();
			            tile.bottom = panelBBox1.bottom + 147;
		            }
			
		            tile.startY = tile.y;
		            tile.startYForScroll = tile.y;
                    units.unshift(tile);
                    this.#objects.push(firstTile);
                } else {
                    create_hierarchy(firstTile, tile);
                }

                new Button(tile);
                this.#map[0].push({...tileInfo});

                const callback = function(i,j) {
                    this.show_info(i,j);
                }.bind(this);

                tile.tapCallback = ()=> callback(i,j);
            }
        }

        units[0].addEventListener("destroy", ()=> scroll.destroy());
		
		add_ticker(units[0], ()=> {
			units[0].y = units[0].startY - scroll.get_scroll();

			for (let i = 0; i < units.length; i++) {
				
				const unit = units[i];
				const previousUnit = units[i - 1];
	
				const panel = unit;
				
				if (i !== 0) {
					panel.y = previousUnit.bottom;
				}
	
			    panel.height = panel.startHeight;

			    panel.set_bottom();

			    scroll.set_limit(panel.bottom + (-units[0].y + units[0].startYForScroll));			
			}
		});

        this.#created_map = true;
        return;
    }

    // Сколько ходов
    get_move() {
        return this.#moves;
    }

    // Сделать ход
    async set_move() {
        if (this.#money < 0) {
           await transition.modal("end game", {type: "bad"}) 
        } else {
            this.start_move();
        }

    }

    // Начало хода
    start_move() {
        ++this.#moves;
       
        this.delete_icon_r();

        this.#researching.forEach(pos => {
            const info =  this.#map[pos[0]][pos[1]];
            info.researched = true;
            info.tile.setAnimation(info.animation);
        });

        this.#researching = [];

        this.#get_finance();
        this.#check_incomes();

        this.#check_costs();

        this.show_info(-1, -1);

        this.check_event();
        this.create_trigger_event();
        this.create_event();

        mainScreen.start_move();
        console.log(this.#correct_value("condition", "tax"))
        console.log("now strikes are ", this.#triggers["strikes"]);
    }

    // Скорректировать
    #correct_value(type, name) {
        const keys = Object.getOwnPropertySymbols(this.#changes[type]);
        let value = 0;

        for (let i = 0; i < keys.length; i++) {
            this.#changes[type][keys[i]].forEach(change => {
                if (change[0] === name) {
                    value += change[1];
                }
            });
        }

        return value;
    }
    
    // Вернуть события
    get_events(type) {
        return this.#events[type];
    }

    // Проверить событие на исход
    check_event() {
        for (let i = 0; i < this.#events.active.length; i++) {
            if (!this.#events.active[i].needEnd) continue;
            --this.#events.active[i].moves;
            if (this.#events.active[i].moves <= 0) {
                this.#events.end.push(this.#events.active[i]);
                this.#events.active[i] = null;
            }
        }

        this.#events.active = this.#events.active.filter(elem => elem !== null);
    }

    // Создать событие
    create_event() {
        if (this.#events.active.length !== 0) {
            for (let i = 0; i < this.#events.active.length; i++) {
                if (this.#events.active[i].needEnd) return;
            }
        };
        const p = Math.floor(Math.random()*100) + 1;
        if (p >= 75) {
            const e = new gEvents();
            this.#events.start.push(e);
        }
        return;
    }

    // Создать событие по триггеру
    create_trigger_event() {
         for (const type in this.#triggers) {
            if (this.#triggers[type] && !this.#once_triggers[type]) {
                const e = gEvents.new_trigger_event(type);
                if (e !== null) {
                    this.#once_triggers[type] = true;
                    this.#events.start.push(e);
                }
            }
        }
    }

    // Конец события
    end_event() {
        const e = this.#events["end"].pop();
        e.states.forEach(state => {
            delete this.#changes.states[state["id"]];
        });
        e.conditions.forEach(condition => {
            delete this.#changes.condition[condition["id"]];
        });

        e.triggers.forEach(trigger => {
            this.#triggers[trigger[0]] = !trigger[1];
            this.#once_triggers[trigger[0]] = false;
        });
        mainScreen.start_move();
    }

    // Начало события
    start_event(variant = 1) {
        const e = this.#events["start"].pop();
        e.states.forEach(state => {
            const arr = [];
            for (let i = 0; i < state["value"].length; i++) {
                const type = state["value"][i][0];
                const change = this.#states[type]*state["value"][i][1];
                arr.push([type, change]);
            }
            this.#changes.states[state["id"]] = arr;
        });
        e.conditions.forEach(condition => {
            const arr = [];
            for (let i = 0; i < condition["value"].length; i++) {
                const type = condition["value"][i][0];
                const change = this.#condition[type]*condition["value"][i][1];
                arr.push([type, change]);
            }
            this.#changes.condition[condition["id"]] = arr;
        });

        e.triggers.forEach(trigger => {
            this.#triggers[trigger[0]] = trigger[1];
        });

        this.#events.active.push(e);
        mainScreen.start_move();
    }

    // Выработка событий
    make_trigger_event(ans) {
        const e = this.#events.start.pop();
        const variant = e.variants[ans];
        if (variant.now) {
            variant.condition.forEach(con => {
                this.#condition[con[0]] *= 1+con[1];
            });
            variant.states.forEach(state => {
                this.#states[state[0]] *= 1+state[1];
            });
            console.log(variant)
            if (variant.money) {
                this.#money += variant.money;
            }
        } else {
            this.#events.active.push({
                type: "w/t choice",
                title: "Результат Вашего выбора",
                btext: "Понятно...",
                description: variant.end,
                condition: variant.condition,
                states: variant.states,
                moves: variant.moves,
                needEnd: true
            });

            console.log(this.#events.active);
        }
    }

    // Конец события триггерного
    end_trigger_event() {
        const e = this.#events.end.pop();
        e.condition.forEach(con => {
            this.#condition[con[0]] *= 1+con[1];
        });

        e.states.forEach(state => {
            this.#states[state[0]] *= 1+state[1];
        })
    }

    // События
    #events = {
        active: [],
        start: [],
        end: []
    }

    // Коллбэк на тайл
    show_info(i, j) {        
        if (this.#frame.inst !== null) {
            this.#frame.inst.destroy();
            this.#frame.inst = null;
        }

        if (i === -1 && j === -1) {
            this.#frame.pos = [-1, -1];
            mainScreen.add_tile_info(null);
            return;
        }

        const info = this.#map[i][j];
        const { tile } = info;

        if (this.#frame.pos[0] === i && this.#frame.pos[1] === j) {
            this.#frame.pos = [-1, -1];
            mainScreen.add_tile_info(null);
            return;
        }

        const inst = this.runtime.objects.tile.createInstance("background", tile.x, tile.y);
        inst.setAnimation("frame");
        create_hierarchy(tile, inst);
        this.#frame.inst = inst;
        this.#frame.pos = [i, j];
        mainScreen.add_tile_info(info)
    }

    // Удаление объектов на другом слое
    clear_objects() {
        this.#objects.forEach(inst => {
            inst.destroy();
        })
    }
}

// Тайл
class Tile {
    static config = null;

    // Уже занятые клетки
    static states = {
        "start" : false,
        "end" : false
    }

    static async init(runtime) {
        if (Tile.config !== null) return;
        Tile.config = await runtime.assets.fetchJson("./files/tiles.json");
    }

    constructor(runtime, x, y, i, j) {
        const tile = runtime.objects.tile.createInstance("background", x, y);
        const state = this.set_state(i, j);
        tile.setAnimation(state.animation);
        if (state.animation !== "start" && state.animation !== "end") {
            tile.setAnimation("unknown");
            tile.animationFrame = Math.floor(Math.random()*5);
        }
        
        const ltc = [
            [0, 0, 0],
            [0, 1, 1],
            [0, 1, 0]
        ];

        const t = [
            [0, 0, 0],
            [1, 1, 1],
            [0, 1, 0]
        ];

        const rtc = [
            [0, 0, 0],
            [1, 1, 0],
            [0, 1, 0]
        ]

        const l = [
            [0, 1, 0],
            [0, 1, 1],
            [0, 1, 0]
        ]

        const r = [
            [0, 1, 0],
            [1, 1, 0],
            [0, 1, 0]
        ]

        const lbc = [                  
            [0, 1, 0],
            [0, 1, 1],
            [0, 0, 0]
        ]

        const rbc = [
            [0, 1, 0],
            [1, 1, 1],
            [0, 0, 0]
        ]

        const b = [
            [0, 1, 0],
            [1, 1, 1],
            [0, 0, 0]
        ]

        const c = [
            [0, 1, 0],
            [1, 1, 1],
            [0, 1, 0]
        ]

        let map = c;

        if (i === 3) {
            if (j === 0) {
                map = lbc;
            } else if (j === 3) {
                map = rbc;
            } else {
                map = b;
            }
        } else if (i === 0) {
            if (j === 0) {
                map = ltc;
            } else if (j === 3) {
                map = rtc;
            } else {
                map = t;
            }
        } else {
            if (j === 0) {
                map = l;
            } else if (j === 3) {
                map = r;
            }
        }

        return {
            tile: tile,
            i: i,
            j: j,
            building: {station: false, map: map},
            ...state
        }
    }

    // Выдает состояние
    set_state(i, j) {
        const { random } = Tile.config;

        const P = Math.floor(Math.random()*100) + 1;
        let an = "";

        if (i === 3 && j === 0) {
            an = "start";
        } else if (i === 0 && j === 3) {
            an = "end";
        } else {
            for (let i = 0; i < random.length; i++) {
                if (P <= random[i][1]) {
                    an = random[i][0];
                    break;
                }
            }
        }

        if (an === "") an = "plant"

        return {
            animation: an,
            af: an === "field" ? Math.floor(Math.random()*3) : 0,
            researched: an === "start" || an === "end" ? true : false,
            action: "build",
            state: Tile.config.tiles[an]
        };
    }
}

class MainScreen {
    runtime;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    state = "main";

    // Вернуть слои
    get_layers() {
        return this.layers;
    }

    async create_window(layers) {
        this.layers = layers;

        this.create_ui();
        this.create_top_br();
    }

    // шапка экрана
    create_ui() {
        const runtime = this.runtime;
        const [,,to,] = this.layers;

        const right = runtime.objects.map.createInstance(to, 1600, 540);
        right.setAnimation("right-field");

        const map = ["main", "money", "trains"];

        const btns = [];
        for (let i = 0; i < map.length; i++) {
            const btn = runtime.objects.map.createInstance(to, 1250, 240+135*i);
            btn.setAnimation(`tab ${map[i]}`);
            btn.state_change = map[i];
            if (map[i] === "main") {
                btn.animationFrame = 1;
            }
            btns.push(btn);            
        }

        btns.forEach(btn => {
            new Button(btn);

            btn.tapCallback = ()=> {
                if (this.state === btn.state_change) return;
                this.change_state(btn.state_change);
                btn.animationFrame = 1;
                btns.forEach(elem => {
                    if (elem.state_change !== btn.state_change) {
                        elem.animationFrame = 0;
                    }
                })
            }
        });
    }

    // шапка главной
    create_top_br() {
        const runtime = this.runtime;
        const [,,to,] = this.layers;

        const bb = runtime.objects.button.createInstance(to, 1465, 110);
        bb.setAnimation("main");

        const bbt = runtime.objects.text.createInstance(to, 0, 0);
        bbt.horizontalAlign = "center";
        bbt.verticalAlign = "center";
        bbt.fontColor = sets.get_color("black");
        bbt.fontFace = sets.get_font("gb");
        bbt.sizePt = 20;
        attach_to_object(bbt, bb);

        add_ticker(bbt, ()=> bbt.text = `${game.get_money().toLocaleString("ru-RU").replace(/, /g, ".")}`);

        const bt = runtime.objects.text.createInstance(to, 0, 0);
        bt.text = "Накопления";
        bt.horizontalAlign = "left";
        bt.verticalAlign = "center";
        bt.fontColor = sets.get_color("black");
        bt.fontFace = sets.get_font("gb");
        bt.sizePt = 20;
        bt.width = 240;
        bt.height = bt.textHeight;
        [bt.x, bt.y] = [1353, 60-bt.height];

        const bm = runtime.objects.button.createInstance(to, 1740, 110);
        bm.setAnimation("main");
        bm.width *= 1.2;

        new Button(bm, ["spring"]);

        bm.tapCallback = ()=> {
            game.set_move();
        }

        const mt = runtime.objects.text.createInstance(to, 0, 0);
        mt.text = `Ходы: ${game.get_move()}`;
        mt.horizontalAlign = "left";
        mt.verticalAlign = "center";
        mt.fontColor = sets.get_color("black");
        mt.fontFace = sets.get_font("gb");
        mt.sizePt = 20;
        mt.width = 240;
        mt.height = mt.textHeight;
        [mt.x, mt.y] = [1628, 60-mt.height];

        add_ticker(mt, ()=> {
            mt.text = `Ходы: ${game.get_move()}`;
        })

        const bmt = runtime.objects.text.createInstance(to, 0, 0);
        bmt.text = `Завершить ход`;
        bmt.horizontalAlign = "center";
        bmt.verticalAlign = "center";
        bmt.fontColor = sets.get_color("black");
        bmt.fontFace = sets.get_font("gb");
        bmt.sizePt = 20;
        attach_to_object(bmt, bm);

        const cb = runtime.objects.map.createInstance(to, 1520, 900);
        cb.setAnimation("cb");

        new Button(cb, ["spring"]);
        cb.tapCallback = async()=> transition.modal("finance");
        
        const stokes = runtime.objects.map.createInstance(to, 1440, 1000);
        stokes.setAnimation("stokes");

        new Button(stokes, ["spring"]);
        stokes.tapCallback = async ()=> {
            await transition.modal("message", {titleText: "Биржа закрыта", description: "К сожалению, биржа откроется только\nв следующем обновлении"});
        }

        const news = runtime.objects.map.createInstance(to, 1680, 1000);
        news.setAnimation("news");

        new Button(news, ["spring"]);

        news.tapCallback = async ()=> {
            await transition.modal("message", {titleText: "Новости закрыты", description: "К сожалению, новости откроются только\nв следующем обновлении"});
        }

        this["main-objects"].push(bb, bbt, bt, bm, mt, bmt, cb, stokes, news);
    }

    // Поменять состояние
    change_state(state) {
        this.state = state;
        
        if (state === "main") {
            this.create_build_research();
        } else if (state === "trains") {
            this.create_trains();
        } else {
            this.create_budget();
        }

        ["main", "money", "trains"].forEach(obj => {
            if (obj !== state) {
                console.log(this[`${obj}-objects`])
                this[`${obj}-objects`].forEach(inst => inst.destroy());
                this[`${obj}-objects`] = [];

                if (obj === "main") {
                    this["build-objects"].forEach(inst => inst.destroy());
                    this["build-objects"] = [];
                }
            }
        });
    }

    // Первая страница
    create_build_research() {
        console.log("стройка")
        this.show_tile_info();
        this.create_top_br();
    }

    create_budget() {
        const runtime = this.runtime;
        const [,,to,] = this.layers;

        const i = game.get_list_incomes();
        const c = game.get_list_costs();

        const scroll = new Scroll({
			runtime,
			layer: runtime.layout.getLayer(to),
			axis: "y",
			screenSize: 1080,
			b_wheel: true,
		});

        const units = [];

        const add = (unit)=> {
            units.push(unit);
            this["money-objects"].push(unit);
        }

        const ti = runtime.objects.text.createInstance(to, 0, 0);
        ti.text = i.length === 0 ? "Доходов пока нет" : "Ваши доходы каждый ход:";
        ti.verticalAlign = "center";
        ti.horizontalAlign = "center";
        ti.fontColor = sets.get_color("black");
        ti.fontFace = sets.get_font("gb");
        ti.sizePt = 24;
        ti.width = 580;
        ti.height = 64;
        [ti.x, ti.y] = [1320, 20];
        add(ti);

        ti.set_bottom = ()=> {
            const panelBBox1 = ti.getBoundingBox();
			ti.bottom = panelBBox1.bottom + 16;
        }

        ti.startY = ti.y;
        ti.startYForScroll = ti.y;

        let sum = 0;
        for (let j = 0; j < i.length; j++) {
            sum += i[j].money;
            const ti = runtime.objects.text.createInstance(to, 0, 0);         
            ti.text = `${i[j].title}: [b]+${i[j].money}[/b]`;
            ti.verticalAlign = "center";
            ti.horizontalAlign = "center";
            ti.fontColor = sets.get_color("black");
            ti.fontFace = sets.get_font("g");
            ti.sizePt = 21;
            ti.width = 580;
            ti.height = 64;
            [ti.x, ti.y] = [1320, units[units.length-1].getBoundingBox().bottom + 16];
            add(ti);

            ti.set_bottom = ()=> {
                const panelBBox1 = ti.getBoundingBox();
			    ti.bottom = panelBBox1.bottom + 16;
            }

            ti.startY = ti.y;
            ti.startYForScroll = ti.y;

            if (j === i.length - 1) {
                const ti = runtime.objects.text.createInstance(to, 0, 0);         
                ti.text = `Общий доход без учета налогов: [b]+${sum}[/b]`;
                ti.verticalAlign = "center";
                ti.horizontalAlign = "center";
                ti.fontColor = sets.get_color("black");
                ti.fontFace = sets.get_font("g");
                ti.sizePt = 21;
                ti.width = 580;
                ti.height = 64;
                [ti.x, ti.y] = [1320, units[units.length-1].getBoundingBox().bottom + 16];
                add(ti);

                ti.set_bottom = ()=> {
                    const panelBBox1 = ti.getBoundingBox();
                    ti.bottom = panelBBox1.bottom + 16;
                }

                ti.startY = ti.y;
                ti.startYForScroll = ti.y;

                const all = sum*(1-game.get_special_c("tax")/100);

                const ti2 = runtime.objects.text.createInstance(to, 0, 0);         
                ti2.text = `Общий доход с учетом налогов: [b]+${Math.floor(all/10)*10}[/b]`;
                ti2.verticalAlign = "center";
                ti2.horizontalAlign = "center";
                ti2.fontColor = sets.get_color("black");
                ti2.fontFace = sets.get_font("g");
                ti2.sizePt = 21;
                ti2.width = 580;
                ti2.height = 64;
                [ti2.x, ti2.y] = [1320, units[units.length-1].getBoundingBox().bottom + 16];
                add(ti2);

                ti2.set_bottom = ()=> {
                    const panelBBox1 = ti2.getBoundingBox();
                    ti2.bottom = panelBBox1.bottom + 16;
                }

                ti2.startY = ti.y;
                ti2.startYForScroll = ti.y;
            }
        }

        sum = 0;
        const tc = runtime.objects.text.createInstance(to, 0, 0);
        tc.text = c.length === 0 ? "Расходов пока нет" : "Ваши расходы каждый ход:";
        tc.verticalAlign = "center";
        tc.horizontalAlign = "center";
        tc.fontColor = sets.get_color("black");
        tc.fontFace = sets.get_font("gb");
        tc.sizePt = 24;
        tc.width = 580;
        tc.height = 64;
        [tc.x, tc.y] = [1320, units[units.length-1].getBoundingBox().bottom + 16];
        add(tc);

        tc.set_bottom = ()=> {
            const panelBBox1 = tc.getBoundingBox();
            tc.bottom = panelBBox1.bottom + 16;
        }

        tc.startY = tc.y;
        tc.startYForScroll = tc.y;

        for (let j = 0; j < c.length; j++) {
            if (c[j].money === 0) continue;
            sum += c[j].money;
            const ti = runtime.objects.text.createInstance(to, 0, 0);         
            ti.text = `${c[j].title}: [b]-${c[j].money}[/b]`;
            ti.verticalAlign = "center";
            ti.horizontalAlign = "center";
            ti.fontColor = sets.get_color("black");
            ti.fontFace = sets.get_font("g");
            ti.sizePt = 21;
            ti.width = 580;
            ti.height = 64;
            [ti.x, ti.y] = [1320, units[units.length-1].getBoundingBox().bottom + 16];
            add(ti);

            ti.set_bottom = ()=> {
                const panelBBox1 = ti.getBoundingBox();
			    ti.bottom = panelBBox1.bottom + 16;
            }

            ti.startY = ti.y;
            ti.startYForScroll = ti.y;

            if (j === c.length - 1) {
                const ti = runtime.objects.text.createInstance(to, 0, 0);         
                ti.text = `Общие расходы: [b]-${sum}[/b]`;
                ti.verticalAlign = "center";
                ti.horizontalAlign = "center";
                ti.fontColor = sets.get_color("black");
                ti.fontFace = sets.get_font("g");
                ti.sizePt = 21;
                ti.width = 580;
                ti.height = 64;
                [ti.x, ti.y] = [1320, units[units.length-1].getBoundingBox().bottom + 16];
                add(ti);

                ti.set_bottom = ()=> {
                    const panelBBox1 = ti.getBoundingBox();
                    ti.bottom = panelBBox1.bottom + 16;
                }

                ti.startY = ti.y;
                ti.startYForScroll = ti.y;
            }
        }


        const field = units[0];

        field.addEventListener("destroy", ()=> scroll.destroy());
		
		add_ticker(field, ()=> {
			field.y = field.startY + scroll.get_scroll();

			for (let i = 0; i < units.length; i++) {
				
				const unit = units[i];
				const previousUnit = units[i - 1];
	
				const panel = unit;
				
				if (i !== 0) {
					panel.y = previousUnit.bottom;
				}
	
			    panel.height = panel.startHeight;

			    panel.set_bottom();

			    scroll.set_limit(panel.bottom + (-field.y + field.startYForScroll));			
			}
		});

    }

    // Третья страница
    create_trains() {
        this.create_top_t();
        this.create_main_t();
    }

    // Начало хода
    async start_move() {
        const eE = game.get_events("end");

        if (eE.length !== 0) {
            console.log(eE)
            if (eE[eE.length-1].type === "trigger_events") {
                return await transition.modal("choice", {event: eE[eE.length-1], type: "end"});
            } else if (eE[eE.length-1].type === "w/t choice") {
                return await transition.modal("w/t choice", {event: eE[eE.length-1], type: "end"});
            } else {
                return await transition.modal("news", {event: eE[eE.length-1], type: "end"});
            }    
        }

        const sE = game.get_events("start");

        if (sE.length !== 0) {
            if (sE[sE.length-1].type === "trigger_events") {
                return await transition.modal("choice", {event: sE[sE.length-1], type: "start"});
            } else if (sE[sE.length-1].type === "w/t choice") {
                return await transition.modal("w/t choice", {event: eE[eE.length-1], type: "start"});
            } else {
                return await transition.modal("news", {event: sE[sE.length-1], type: "start"});
            }
        }
    }

    info = null;

    create_top_t() {
        const runtime = this.runtime;
        const [,,to,] = this.layers;

        const rb = runtime.objects.resource.createInstance(to, 1427, 80);
        rb.setAnimation("red block");

        const rbt = runtime.objects.text.createInstance(to, 0, 0);
        rbt.text = "Ресурсы";
        rbt.verticalAlign = "center";
        rbt.horizontalAlign = "center";
        rbt.fontColor = sets.get_color("white");
        rbt.fontFace = sets.get_font("gb");
        rbt.sizePt = 21;
        rbt.width = 122;
        rbt.height = 36;
        [rbt.x, rbt.y] = [1368, 32];

        const panel = runtime.objects.build_field.createInstance(to, 1600, 66);
        [panel.width, panel.height] = [502, 350];

        const map = [
            "Ж/д полотно", "Уголь"
        ];

        for (let i = 0; i < map.length; i++) {
            const name = map[i];
            const t1 = runtime.objects.text.createInstance(to, 0, 0);
            t1.text = name;
            t1.verticalAlign = "bottom";
            t1.horizontalAlign = "left";
            t1.fontColor = sets.get_color("black");
            t1.fontFace = sets.get_font("g");
            t1.sizePt = 15;
            t1.width = 210;
            t1.height = 32;
            [t1.x, t1.y] = [1368, 70+37*i];

            const t2 = runtime.objects.text.createInstance(to, 0, 0);
            t2.verticalAlign = "bottom";
            t2.horizontalAlign = "left";
            t2.fontColor = sets.get_color("black");
            t2.fontFace = sets.get_font("g");
            t2.sizePt = 15;
            t2.width = 210;
            t2.height = 32;
            [t2.x, t2.y] = [1618, 70+37*i];

            const line = runtime.objects.resource.createInstance(to, 1600, 105+35*i);
            line.setAnimation("red line");

            add_ticker(t2, ()=> {
                if (name === "Уголь") {
                    t2.text = game.get_coal();
                } else {
                    t2.text = game.get_rail();
                }
            })

            this["trains-objects"].push(t1, t2, line);
        }

        const t1 = runtime.objects.text.createInstance(to, 0, 0);
        t1.text = "Людские ресурсы";
        t1.verticalAlign = "center";
        t1.horizontalAlign = "left";
        t1.fontColor = sets.get_color("black");
        t1.fontFace = sets.get_font("g");
        t1.sizePt = 15;
        t1.width = 210;
        t1.height = 32;
        [t1.x, t1.y] = [1368, 142];

        const scale = runtime.objects.resource.createInstance(to, 1600, 190);
        scale.setAnimation("scale");

        const pin = runtime.objects.resource.createInstance(to, scale.getBoundingBox().left + scale.width * game.get_people()/100, 220);
        pin.setAnimation("pin");
        add_ticker(pin, ()=> {
            pin.x = scale.getBoundingBox().left + scale.width * game.get_people()/100;
        });

        const legends = [
            "Время строительства [b]+1 ход[/b],\nне больше [b]одного[/b] рейса в пути",
            "Время строительства [b]стандартное[/b],\nдо [b]трёх[/b] одновременно рейсов в пути",
            "До [b]двух объектов[/b] в строительстве,\nдо [b]пяти[/b] рейсов одновременно в пути"  
        ];

        for (let i = 0; i < legends.length; i++) {
            const l = runtime.objects.resource.createInstance(to, 1377, 270+50*i);
            l.setAnimation("legend");
            l.animationFrame = i;

            const t = runtime.objects.text.createInstance(to, 0, 0);
            t.text = legends[i];
            t.verticalAlign = "top";
            t.horizontalAlign = "left";
            t.fontFace = sets.get_font("g");
            t.fontColor = sets.get_color("black");
            t.sizePt = 12;
            t.width = 360;
            t.height = 42;
            [t.x, t.y] = [1398, l.getBoundingBox().top-10];

             this["trains-objects"].push(l, t);
        }



        this["trains-objects"].push(rb, rbt, panel, t1, scale, pin);
    }

    create_main_t() {
        const runtime = this.runtime;
        const [,,to,] = this.layers;

        const t = runtime.objects.text.createInstance(to, 0, 0);
        t.text = "Вагоны";
        t.verticalAlign = "center";
        t.horizontalAlign = "center";
        t.fontColor = sets.get_color("black");
        t.fontFace = sets.get_font("gb");
        t.sizePt = 21;
        t.width = 122;
        t.height = 36;
        [t.x, t.y] = [1368, 443];

        const m = runtime.objects.text.createInstance(to, 0, 0);
        m.text = `Накопления: ${game.get_money().toLocaleString("ru-RU").replace(/,/g, " ")}`;
        m.verticalAlign = "center";
        m.horizontalAlign = "left";
        m.fontColor = sets.get_color("black");
        m.fontFace = sets.get_font("gb");
        m.sizePt = 21;
        m.width = 278;
        m.height = 36;
        [m.x, m.y] = [1520, 443];

        add_ticker(m, ()=> {
            m.text = `Накопления: ${game.get_money().toLocaleString("ru-RU").replace(/,/g, " ")}`;
        });

        const map = [
            ["Локомотивы", "l", "Без локомотива нельзя сформировать состав"],
            ["Грузовые", "g", "С помощью грузовых вагонов можно возить товары и получать за это прибыль"],
            ["Купе", "k", "Вагоны купе нужны для курсирования пассажирских поездов"],
            ["Купе люкс", "kl", "Купе люкс предназначены для богатых пассажиров, но и прибыли они принесут больше"]
        ];

        for (let i = 0; i < map.length; i++) {
            const t = runtime.objects.text.createInstance(to, 0, 0);
            t.text = map[i][0];
            t.verticalAlign = "center";
            t.horizontalAlign = "left";
            t.fontColor = sets.get_color("black");
            t.fontFace = sets.get_font("g");
            t.sizePt = 14;
            t.width = 122;
            t.height = 36;
            [t.x, t.y] = [1300, 490+i*110];

            const train = runtime.objects.resource.createInstance(to, 1450, 555+110*i);
            train.setAnimation("train");
            train.animationFrame = i;

            const n = runtime.objects.text.createInstance(to, 0, 0);
            n.text = `${game.get_train(map[i][1])}`;
            n.verticalAlign = "bottom";
            n.horizontalAlign = "left";
            n.fontColor = sets.get_color("black");
            n.fontFace = sets.get_font("gb");
            n.sizePt = 36;
            n.width = 110;
            n.height = 72;
            [n.x, n.y] = [1550, 520 + 110*i];

            add_ticker(n, ()=> {
                n.text = `${game.get_train(map[i][1])}`;
            });

            const info = runtime.objects.resource.createInstance(to, 1690, 560 + 110*i);
            info.setAnimation("info");

            new Button(info, ["spring"]);

            let infoShowed = false;
            let timer = 0;

            const b = runtime.objects.button.createInstance(to, 1820, 555 + 110*i);
            b.setAnimation("main");
            b.width *= 0.75;
            b.height *= 0.75;

            const bt = runtime.objects.text.createInstance(to, 0, 0);
            bt.text = "Купить";
            bt.horizontalAlign = "center";
            bt.verticalAlign = "center";
            bt.fontColor = sets.get_color("black");
            bt.fontFace = sets.get_font("g");
            bt.sizePt = 20;
            attach_to_object(bt, b);

            new Button(b, ["spring"]);

            b.tapCallback = () => {
                game.buy_train(map[i][1]);
            }

            info.tapCallback = ()=> {
                if (infoShowed) return;
                timer = 5;
                infoShowed = true;
                info.change_activity(false);
                b.change_activity(false);

                const panel = runtime.objects.build_field.createInstance(to, info.x + 110, info.y-115);
                [panel.width, panel.height] = [232, 132];
                create_hierarchy(info, panel, {transformX: false,
	                transformY: false,
                    transformWidth: false,
                    transformHeight: false,
                    //transformAngle: true,
                    destroyWithParent: true});

                const t = runtime.objects.text.createInstance(to, 0, 0);
                t.text = map[i][2] + `\nСтоимость одной штуки [b]${game.get_c_train(map[i][1])}[/b]`;
                t.horizontalAlign = "center";
                t.verticalAlign = "center";
                t.fontColor = sets.get_color("black");
                t.fontFace = sets.get_font("g");
                t.sizePt = 11;
                t.width = 220;
                t.height = 122;
                [t.x, t.y] = [panel.getBoundingBox().left + 6, panel.y + 5];
                create_hierarchy(panel, t);

                const id = add_ticker(info, ()=> {
                    timer -= runtime.dt;
                    if (timer <= 0) {
                        delete_ticker(id);
                        infoShowed = false;
                        panel.destroy();
                        info.change_activity(true);
                        b.change_activity(true);
                    }
                })

                
            }

            const l = runtime.objects.resource.createInstance(to, 1600, 590 + 110*i);
            l.setAnimation("red line");
            l.width = 640;

            this["trains-objects"].push(t, train, n, info, b, l);
        }

        
        const r = runtime.objects.button.createInstance(to, 1600, 1020);
        r.setAnimation("main");

        new Button(r, ["spring"]);

        const rt = runtime.objects.text.createInstance(to, 0, 0);
        rt.text = "Рейсы";
        rt.verticalAlign = "center";
        rt.horizontalAlign = "center";
        rt.fontColor = sets.get_color("black");
        rt.fontFace = sets.get_font("gb");
        rt.sizePt = 21;
        rt.width = 241;
        rt.height = 36;
        [rt.x, rt.y] = [1480, 940];

        const rbt =  runtime.objects.text.createInstance(to, 0, 0);
        rbt.text = "Расписание";
        rbt.verticalAlign = "center";
        rbt.horizontalAlign = "center";
        rbt.fontColor = sets.get_color("black");
        rbt.fontFace = sets.get_font("gb");
        rbt.sizePt = 21;
        attach_to_object(rbt, r);

        this["trains-objects"].push(t, m, r, rt, rbt);
    }

    // Очистка состояний
    refresh() {
        this["build-objects"]= [];
        this.bbo = [];
        this.bro = [];
        this["main-objects"] = [];
        this["money-objects"] = [];
        this["trains-objects"] = [];
    }
    
    "build-objects"= [];
    bbo = [];
    bro = [];
    "main-objects" = [];
    "money-objects"= [];
    "trains-objects"= [];

    // Добавить инфу по тайлу
    add_tile_info(info) {
        this.info = info;
        if (this.state === "main") {
            this.show_tile_info(info);
        }
        return;
    }

    // Показать инфу о тайле
    show_tile_info() {
        this["build-objects"].forEach(inst => inst.destroy());
        this["build-objects"] = [];
        this.bbo = [];
        this.bro = [];
        if (this.info === null) {
            return;
        } 

        const runtime = this.runtime;
        const [,,to,] = this.layers;

        const an = this.info.tile.animationName;

        const tile = runtime.objects.tile.createInstance(to, 1500, 320);
        tile.setAnimation(an);
        this["build-objects"].push(tile);

        ["top", "left", "bottom", "right"].forEach(dir => {
            const x = dir === "top" || dir === "bottom" ? tile.x : tile.getBoundingBox()[dir];
            const y = dir === "top" || dir === "bottom" ? tile.getBoundingBox()[dir] : tile.y;

            const dt = runtime.objects.map.createInstance(to, x, y);
            dt.setAnimation("dotted");
            if (dir === "top" || dir === "bottom") {
                dt.angle = Math.PI/2;
            }
            this["build-objects"].push(dt);
        });

        const btns = [];

        const panel = runtime.objects.build_field.createInstance(to, 1600, 560);
        [panel.width, panel.height] = [494, 256];
        this["build-objects"].push(panel);

        const add_info = function(name) {
            if (name === "build") {
                this.bro.forEach(inst => {
                    this["build-objects"] = this["build-objects"].filter(elem => elem.uid !== inst.uid);
                    inst.destroy();
                });
                this.bro = [];
            } else {
                this.bbo.forEach(inst => {
                    this["build-objects"] = this["build-objects"].filter(elem => elem.uid !== inst.uid);
                    inst.destroy();
                });
                this.bbo = [];
            }

            const researched = game.get_research(this.info["i"], this.info["j"]);

            const builded = false;

            if (name === "build") {
                if (this.info.researched) {
                    const map = {
                        "station" : [[1, 1780, 680]],
                        "rail" : [
                            [[0, 1660, 750], [
                                [0, 0, 0],
                                [1, 1, 1],
                                [0, 0, 0]
                            ]],
                            [[1, 1660, 650], [
                                [0,1,0],
                                [0,1,0],
                                [0,1,0]
                            ]]
                        ],
                        "rail corner" : [
                            [[0, 1430, 640], [
                                [0,0,0],
                                [0,1,1],
                                [0,1,0]
                            ]],
                            [[1, 1530, 640], [
                                [0, 0, 0],
                                [1, 1, 0],
                                [0, 1, 0]
                            ]],[
                            [2, 1430, 740], [
                                [0, 1, 0],
                                [0, 1, 1],
                                [0, 0, 0]
                            ]],
                            [[3, 1530, 740], [
                                [0, 1, 0],
                                [1, 1, 0],
                                [0, 0, 0]
                            ]]
                        ]
                    }

                    const tileMap = {station: [], rail: [], "rail corner" : []};

                    const tmap = this.info.building.map;
                    console.log(tmap)

                    if (!this.info.building.station) {
                        tileMap.station = map["station"];
                    }

                    for (const type in map) {
                        if (type === "station") continue;
                        for (let i = 0; i < map[type].length; i++) {
                            const pmap = map[type][i][1];
                            let flag = true;
                            for (let a = 0; a < pmap.length; a++) {
                                for (let b = 0; b < pmap[a].length; b++) {
                                    if (pmap[a][b] !== 1) continue;
                                    if (pmap[a][b] !== tmap[a][b]) {
                                        flag = false;
                                        break;
                                    }
                                }
                                if (!flag) break;
                            }

                            if (flag) {
                                tileMap[type].push(map[type][i][0]);
                            }
                        } 
                    }

                    for (const type in tileMap) {
                        for (let i = 0; i < tileMap[type].length; i++) {
                            const el = runtime.objects.bar.createInstance(to, tileMap[type][i][1], tileMap[type][i][2]);
                            el.setAnimation(type);
                            el.animationFrame = tileMap[type][i][0];
                            this["build-objects"].push(el);
                        }

                    }

                    

                } else {
                    const text = runtime.objects.text.createInstance(to, 0, 0);
                    text.verticalAlign = "center";
                    text.horizontalAlign = "center";
                    text.fontColor = sets.get_color("black");
                    text.fontFace = sets.get_font("g");
                    text.sizePt = 20;
                    text.width = 494;
                    text.height = 256;
                    [text.x, text.y] = [1353, 560];
                    this.bbo.push(text);
                    this["build-objects"].push(text);

                    if (researched) { // Исследуется
                        text.text = "Вы не можете строить, так как идет исследование территории!"
                    } else if (builded) { // Строится
                        text.text = "Вы не можете строить, так как уже идет стройка!"
                    } else {
                        text.text = "Вы еще не исследовали эту территорию!";
                    }
                }
            } else {
                const text = runtime.objects.text.createInstance(to, 0, 0);
                text.verticalAlign = "center";
                text.horizontalAlign = "center";
                text.fontColor = sets.get_color("black");
                text.fontFace = sets.get_font("g");
                text.sizePt = 20;
                text.width = 494;
                [text.x, text.y] = [1353, 560];
                this.bro.push(text);
                this["build-objects"].push(text);

                if (researched) { // Исследуется
                    text.text = "Территория уже исследуется";
                    text.height = 256;
                } else if (this.info.researched) {
                    text.text = "Вы уже исследовали эту территорию!";
                    text.height = 256;
                } else {
                    text.text = "Вы хотите исследовать эту территорию?";
                    text.height = 128;

                    const b = runtime.objects.button.createInstance(to, 1600, 740);
                    b.setAnimation("blue");
                    [b.width, b.height] = [b.width*1.25, b.height*1.25]

                    new Button(b, ["spring"]);

                    b.tapCallback = ()=> {
                        game.set_research(this.info["i"], this.info["j"]);
                    }

                    const btext = runtime.objects.text.createInstance(to, 0, 0);
                    btext.text = "Да";
                    btext.verticalAlign = "center";
                    btext.horizontalAlign = "center";
                    btext.fontColor = sets.get_color("white");
                    btext.fontFace = sets.get_font("g");
                    btext.sizePt = 20;
                    attach_to_object(btext, b);

                    this.bro.push(b, btext);
                    this["build-objects"].push(b, btext);
                }
            }
        }.bind(this);

        ["build", "research"].forEach(doing => {
            const y = doing === "build" ? 230 : 350;  
            const btn = runtime.objects.map.createInstance(to, 1730, y);
            btn.setAnimation(doing);
            if (this.info.action === doing) {
                btn.animationFrame = 1;
            }

            btns.push(btn);

            new Button(btn);

            btn.tapCallback = ()=> {
                btn.animationFrame = 1;
                this.info.action = doing;
                btns[doing === "research" ? 0 : 1].animationFrame = 0;
                add_info(doing);
            }

            this["build-objects"].push(btn);
        });

        add_info(this.info.action);
    }
    
}

// Событие без выбора
class NCEvent {
    runtime = null;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    create_window(layers, info) {
        const runtime = this.runtime;
        this.layers = layers;

        const [tm, tmo] = this.layers;

        sets.create_modal_background(tm);

        this.create_news(info);

        const close = runtime.objects.button.createInstance(tmo, 100, 260);
        close.setAnimation("close");
        new Button(close, ["spring"]);

        close.tapCallback = async ()=> {
            await transition.modal_back();
            if (info.type === "start") {
                game.start_event();
            } else {
                game.end_event();
            }
        };
    }   

    // Создать новости
    create_news(info) {
        const runtime = this.runtime;
        const [,tmo] = this.layers;

        const { event, type } = info;
        const {title, description, af, end } = event;

        const news = runtime.objects.events.createInstance(tmo, 600, 620);
        news.setAnimation("news");

        const icon = runtime.objects.events.createInstance(tmo, 880, 750);
        icon.setAnimation("non chosen");
        icon.animationFrame = af;

        const tt = runtime.objects.text.createInstance(tmo, 0, 0);
        tt.text = type === "start" ? title : end.title;
        tt.horizontalAlign = "center";
        tt.verticalAlign = "center";
        tt.fontColor = sets.get_color("black");
        tt.fontFace = sets.get_font("gb");
        tt.sizePt = 34;
        tt.width = 845;
        tt.height = 120;
        [tt.x, tt.y] = [180, 420];

        const td = runtime.objects.text.createInstance(tmo, 0, 0);
        td.text = type === "start" ? description : end.description;
        td.horizontalAlign = "left";
        td.verticalAlign = "top";
        td.fontColor = sets.get_color("black");
        td.fontFace = sets.get_font("g");
        td.sizePt = 22;
        td.width = 513;
        td.height = 351;
        [td.x, td.y] = [180, 575];
    }
}

// Событие с выбором
class CEvent {
    runtime = null;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    create_window(layers, info) {
        const runtime = this.runtime;
        this.layers = layers;

        const [tm, tmo] = this.layers;

        sets.create_modal_background(tm);

        this.create_main(info);

        this.create_choice(info);
    }

    // Верх и вопрос
    create_main(info) {
        const runtime = this.runtime;
        const [tm, tmo] = this.layers;

        const { event } = info;
        const { question } = event;

        const panel = runtime.objects.build_field.createInstance(tmo, 600, 340);
        [panel.width, panel.height] = [1000, 560];

        const top = runtime.objects.events.createInstance(tmo, 600, 340);
        top.setAnimation("chosen title");

        const ttop = runtime.objects.text.createInstance(tmo, 0, 0);
        ttop.text = "Пора принять решение";
        ttop.horizontalAlign = "center";
        ttop.verticalAlign = "center";
        ttop.fontColor = sets.get_color("white");
        ttop.fontFace = sets.get_font("g");
        ttop.sizePt = 22;
        attach_to_object(ttop, top);

        const attention = runtime.objects.events.createInstance(tmo, 840, 300);
        attention.setAnimation("attention");

        const t = runtime.objects.text.createInstance(tmo, 0, 0);
        t.text = question;
        t.horizontalAlign = "center";
        t.verticalAlign = "center";
        t.fontColor = sets.get_color("black");
        t.fontFace = sets.get_font("g");
        t.sizePt = 22;
        t.width = 820;
        t.height = 200;
        [t.x, t.y] = [190, 420];
    }

    // Создать ответы
    create_choice(info) {
        const runtime = this.runtime;
        const [tm, tmo] = this.layers;

        const { event } = info;
        const { variants } = event;

        console.log(event)
            const ans1 = variants[0];
            const ans2 = variants[1];

            const p1 = runtime.objects.events.createInstance(tmo, 360, 750);
            p1.setAnimation("chosen answer");

            const t1 = runtime.objects.text.createInstance(tmo, 0, 0);
            t1.text = ans1.answer;
            t1.horizontalAlign = "center";
            t1.verticalAlign = "center";
            t1.fontColor = sets.get_color("black");
            t1.fontFace = sets.get_font("g");
            t1.sizePt = 22;
            attach_to_object(t1, p1);     

            const p2 = runtime.objects.events.createInstance(tmo, 840, 750);
            p2.setAnimation("chosen answer");

            const t2 = runtime.objects.text.createInstance(tmo, 0, 0);
            t2.text = ans2.answer;
            t2.horizontalAlign = "center";
            t2.verticalAlign = "center";
            t2.fontColor = sets.get_color("black");
            t2.fontFace = sets.get_font("g");
            t2.sizePt = 22;
            attach_to_object(t2, p2);    

            [[p1, 0], [p2, 1]].forEach(b => {
                new Button(b[0], ["spring"]);

                b[0].tapCallback = async ()=> {
                    await transition.modal_back();
                    game.make_trigger_event(b[1]);
                }
            })
    }
}

// Результат события с выбором
class REvent {
    runtime = null;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    create_window(layers, info) {
        const runtime = this.runtime;
        this.layers = layers;

        const [tm, tmo] = this.layers;

        sets.create_modal_background(tm);

        this.create_main(info);
    }

    create_main(info) {
        const runtime = this.runtime;
        const [tm, tmo] = this.layers;

        const { event } = info;
        const { title, description, btext } = event;

        const panel = runtime.objects.build_field.createInstance(tmo, 600, 340);
        [panel.width, panel.height] = [1000, 540];

        const top = runtime.objects.events.createInstance(tmo, 600, 340);
        top.setAnimation("result title");

        const ttop = runtime.objects.text.createInstance(tmo, 0, 0);
        ttop.text = title;
        ttop.horizontalAlign = "center";
        ttop.verticalAlign = "center";
        ttop.fontColor = sets.get_color("white");
        ttop.fontFace = sets.get_font("g");
        ttop.sizePt = 22;
        attach_to_object(ttop, top);

        const attention = runtime.objects.events.createInstance(tmo, 840, 300);
        attention.setAnimation("attention");

        const t = runtime.objects.text.createInstance(tmo, 0, 0);
        t.text = description;
        t.horizontalAlign = "center";
        t.verticalAlign = "center";
        t.fontColor = sets.get_color("black");
        t.fontFace = sets.get_font("g");
        t.sizePt = 22;
        t.width = 820;
        t.height = 200;
        [t.x, t.y] = [190, 420];

        const b = runtime.objects.button.createInstance(tmo, 600, 800);
        b.setAnimation("red");
        b.width *= 1.7;
        b.height *= 1.7;

        new Button(b, ["spring"]);

        b.tapCallback = async ()=> {
            await transition.modal_back();
            game.end_trigger_event();
        }

        const bt = runtime.objects.text.createInstance(tmo, 0, 0);
        bt.text = btext;
        bt.horizontalAlign = "center";
        bt.verticalAlign = "center";
        bt.fontColor = sets.get_color("white");
        bt.fontFace = sets.get_font("g");
        bt.sizePt = 22;
        attach_to_object(bt, b);
    }
}

class EndGame {
    runtime = null;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    create_window(layers, info) {
        const runtime = this.runtime;
        this.layers = layers;

        const [tm, tmo] = this.layers;

        sets.create_modal_background(tm);

        this.create_main(info.type);
    }

    create_main(type) {
        const runtime = this.runtime;
        const [tm, tmo] = this.layers;

        const panel = runtime.objects.build_field.createInstance(tmo, 640, 400);
        [panel.width, panel.height] = [540, 260];

        const icon = runtime.objects.end.createInstance(tmo, 640, 360);
        icon.setAnimation(type);

        const title = runtime.objects.text.createInstance(tmo, 0, 0);
        title.text = type === "good" ? "Поздравляем!" : "Падение близко!";
        title.verticalAlign = "center";
        title.horizontalAlign = "center";
        title.fontColor = sets.get_color("black");
        title.fontFace = sets.get_font("gb");
        title.sizePt = 24;
        title.width = 500;
        title.height = 48;
        [title.x, title.y] = [390, 450];

        const desc = runtime.objects.text.createInstance(tmo, 0, 0);
        desc.text = type === "good" ? "Вы завершили один из самых\nважных маршрутов Ле Гранд!" : "Этот ход приведет к краху\nВашей империи и Вы всё потеряете!";
        desc.verticalAlign = "center";
        desc.horizontalAlign = "center";
        desc.fontColor = sets.get_color("black");
        desc.fontFace = sets.get_font("g");
        desc.sizePt = 18;
        desc.width = 500;
        desc.height = 90;
        [desc.x, desc.y] = [390, 490];

        if (type === "good") {
            const b = runtime.objects.button.createInstance(tmo, 640, 620);
            b.setAnimation("long blue");

            new Button(b, ["spring"]);

            b.tapCallback = async ()=> {
                await transition.modal_back();
                await game.end_game("good");
            }

            const bt = runtime.objects.text.createInstance(tmo, 0, 0);
            bt.text = "К результатам!";
            bt.horizontalAlign = "center";
            bt.verticalAlign = "center";
            bt.fontFace = sets.get_font("g");
            bt.fontColor = sets.get_color("white");
            bt.sizePt = 18;
            attach_to_object(bt, b);
        } else {
            const b1 = runtime.objects.button.createInstance(tmo, 510, 620);
            b1.setAnimation("long red");

            new Button(b1, ["spring"]);

            b1.tapCallback = async ()=> {
                await transition.modal_back();
                await game.end_game("bad");
            }

            const bt1 = runtime.objects.text.createInstance(tmo, 0, 0);
            bt1.text = "Завершить игру";
            bt1.horizontalAlign = "center";
            bt1.verticalAlign = "center";
            bt1.fontFace = sets.get_font("g");
            bt1.fontColor = sets.get_color("white");
            bt1.sizePt = 18;
            attach_to_object(bt1, b1);

            const b2 = runtime.objects.button.createInstance(tmo, 770, 620);
            b2.setAnimation("long blue");

            new Button(b2, ["spring"]);

            b2.tapCallback = async ()=> {
                await transition.modal_back();
            }

            const bt2 = runtime.objects.text.createInstance(tmo, 0, 0);
            bt2.text = "Подумать ещё";
            bt2.horizontalAlign = "center";
            bt2.verticalAlign = "center";
            bt2.fontFace = sets.get_font("g");
            bt2.fontColor = sets.get_color("white");
            bt2.sizePt = 18;
            attach_to_object(bt2, b2);
        }
    }
}

class Message {
    runtime = null;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    create_window(layers, info) {
        const runtime = this.runtime;
        this.layers = layers;

        const [tm, tmo] = this.layers;

        sets.create_modal_background(tm);

        this.create_main(info);
    }

    create_main(info = {}) {
        const runtime = this.runtime;
        const [tm, tmo] = this.layers;

        const { 
            titleText = "Мы проверили наш счет...", 
            description = "Кажется, нам не хватает средств\nдля проведения данной операции...\nОчень жаль", 
            buttons = [{text: "Понятно", tapCallback: async()=> transition.modal_back()}]
        } = info;

        const panel = runtime.objects.build_field.createInstance(tmo, 640, 400);
        [panel.width, panel.height] = [540, 260];

        const icon = runtime.objects.events.createInstance(tmo, 640, 390);
        icon.setAnimation("chosen title");

        const title = runtime.objects.text.createInstance(tmo, 0, 0);
        title.text = titleText;
        title.verticalAlign = "center";
        title.horizontalAlign = "center";
        title.fontColor = sets.get_color("white");
        title.fontFace = sets.get_font("gb");
        title.sizePt = 24;
        title.width = 500;
        title.height = 90;
        [title.x, title.y] = [390, icon.getBoundingBox().top];

        const desc = runtime.objects.text.createInstance(tmo, 0, 0);
        desc.text = description;
        desc.verticalAlign = "center";
        desc.horizontalAlign = "center";
        desc.fontColor = sets.get_color("black");
        desc.fontFace = sets.get_font("g");
        desc.sizePt = 18;
        desc.width = 500;
        desc.height = 90;
        [desc.x, desc.y] = [390, 465];

        if (buttons.length === 1) {
            const b = runtime.objects.button.createInstance(tmo, 640, 620);
            b.setAnimation("long blue");

            new Button(b, ["spring"]);

            b.tapCallback = buttons[0].tapCallback;

            const bt = runtime.objects.text.createInstance(tmo, 0, 0);
            bt.text = buttons[0].text;
            bt.horizontalAlign = "center";
            bt.verticalAlign = "center";
            bt.fontFace = sets.get_font("g");
            bt.fontColor = sets.get_color("white");
            bt.sizePt = 18;
            attach_to_object(bt, b);
        } else if (buttons.length === 2) {
            const b1 = runtime.objects.button.createInstance(tmo, 510, 620);
            b1.setAnimation("long red");

            new Button(b1, ["spring"]);

            b1.tapCallback = buttons[0].tapCallback;

            const bt1 = runtime.objects.text.createInstance(tmo, 0, 0);
            bt1.text = buttons[0].text;
            bt1.horizontalAlign = "center";
            bt1.verticalAlign = "center";
            bt1.fontFace = sets.get_font("g");
            bt1.fontColor = sets.get_color("white");
            bt1.sizePt = 18;
            attach_to_object(bt1, b1);

            const b2 = runtime.objects.button.createInstance(tmo, 770, 620);
            b2.setAnimation("long blue");

            new Button(b2, ["spring"]);

            b2.tapCallback = buttons[1].tapCallback;

            const bt2 = runtime.objects.text.createInstance(tmo, 0, 0);
            bt2.text = buttons[1].text;
            bt2.horizontalAlign = "center";
            bt2.verticalAlign = "center";
            bt2.fontFace = sets.get_font("g");
            bt2.fontColor = sets.get_color("white");
            bt2.sizePt = 18;
            attach_to_object(bt2, b2);
        }
    }
}

class Finance {
    runtime = null;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    create_window(layers, info) {
        const runtime = this.runtime;
        this.layers = layers;

        const [tm, tmo] = this.layers;

        this.create_all(); 
        this.create_main();
    }

    create_all() {
        const runtime = this.runtime;
        const [tm, tmo] = this.layers;

        const scroll = new Scroll({
			runtime,
			layer: runtime.layout.getLayer(tmo),
			axis: "y",
			screenSize: 1000,
			b_wheel: true,
		});

        const units = [];

        const v = game.get_vklads();
        const c = game.get_credits();

        const vt = runtime.objects.text.createInstance(tmo, 0, 0);
        vt.text = v.length === 0 ? "у Вас нет вкладов на счету" : 'Ваши вклады';
        vt.horizontalAlign = "center";
        vt.verticalAlign = "center";
        vt.fontFace = sets.get_font("gb");
        vt.fontColor = sets.get_color("black");
        vt.sizePt = 24;
        vt.width = 600;
        vt.height = 64;
        [vt.x, vt.y] = [340, 730];

        vt.set_bottom = ()=> {
            const panelBBox1 = vt.getBoundingBox();
			vt.bottom = panelBBox1.bottom + 16;
        }

        vt.startY = vt.y;
        vt.startYForScroll = vt.y;
        units.push(vt);

        for (let i = 0; i < v.length; i++) {
            const t = runtime.objects.text.createInstance(tmo, 140, units[units.length-1].getBoundingBox().bottom + 16);
            t.text = `Вклад [b]№${v[i]["id"]}[/b] на сумму [b]${v[i].sum}[/b], осталось ходов: [b]${v[i].moves}[/b]`;
            t.horizontalAlign = "center";
            t.verticalAlign = "center";
            t.fontFace = sets.get_font("g");
            t.fontColor = sets.get_color("black");
            t.sizePt = 24;
            t.width = 1000;
            t.height = 64;

            t.set_bottom = ()=> {
                const panelBBox1 = t.getBoundingBox();
			    t.bottom = panelBBox1.bottom + 16;
            }

            t.startY = t.y;
            t.startYForScroll = t.y;

            units.push(t);
        }

        const ct = runtime.objects.text.createInstance(tmo, 340, units[units.length-1].getBoundingBox().bottom + 16);
        ct.text = c.length === 0 ? "у Вас нет кредитов" : 'Ваши кредиты';
        ct.horizontalAlign = "center";
        ct.verticalAlign = "center";
        ct.fontFace = sets.get_font("gb");
        ct.fontColor = sets.get_color("black");
        ct.sizePt = 24;
        ct.width = 600;
        ct.height = 64;
        [ct.x, ct.y] = [340, units[units.length-1].getBoundingBox().bottom + 16];

        units.push(ct);

        ct.set_bottom = ()=> {
            const panelBBox1 = ct.getBoundingBox();
			ct.bottom = panelBBox1.bottom + 16;
        }

        for (let i = 0; i < c.length; i++) {
            const t = runtime.objects.text.createInstance(tmo, 140, units[units.length-1].getBoundingBox().bottom + 16);
            t.text = `Кредит [b]№${c[i]["id"]}[/b] на сумму [b]${c[i].sum*12}[/b], осталось ходов: [b]${c[i].moves}[/b]`;
            t.horizontalAlign = "center";
            t.verticalAlign = "center";
            t.fontFace = sets.get_font("g");
            t.fontColor = sets.get_color("black");
            t.sizePt = 24;
            t.width = 1000;
            t.height = 64;

            t.set_bottom = ()=> {
                const panelBBox1 = t.getBoundingBox();
			    t.bottom = panelBBox1.bottom + 16;
            }

            t.startY = t.y;
            t.startYForScroll = t.y;

            units.push(t);
        }

        const field = units[0];

        field.addEventListener("destroy", ()=> scroll.destroy());
		
		add_ticker(field, ()=> {
			field.y = field.startY + scroll.get_scroll();

			for (let i = 0; i < units.length; i++) {
				
				const unit = units[i];
				const previousUnit = units[i - 1];
	
				const panel = unit;
				
				if (i !== 0) {
					panel.y = previousUnit.bottom;
				}
	
			    panel.height = panel.startHeight;

			    panel.set_bottom();

			    scroll.set_limit(panel.bottom + (-field.y + field.startYForScroll));			
			}
		});


        const mask1 = runtime.objects.mask.createInstance(tmo, 40, 250);
        [mask1.width, mask1.height] = [1120, 470];
        mask1.blendMode = "destination-out";

        const mask2 = runtime.objects.mask.createInstance(tmo, 40, 990);
        [mask2.width, mask2.height] = [1120, 200];
        mask2.blendMode = "destination-out";


    }

    // Основной экран
    create_main() {
        const runtime = this.runtime;
        const [tm, tmo] = this.layers;

        const panel = runtime.objects.build_field.createInstance(tm, 640, 250);
        [panel.width, panel.height] = [1120, 750];

        const close = runtime.objects.button.createInstance(tmo, 80, 260);
        close.setAnimation("close");

        new Button(close, ["spring"]);

        close.tapCallback = async()=> {
            await transition.modal_back();
        }

        const top = runtime.objects.finance.createInstance(tmo, 640, 250);
        top.setAnimation("cb title");

        const title = runtime.objects.text.createInstance(tmo, 0, 0);
        title.text = `Ставка Центрального банка ${game.get_special_c("procent")}%`
        title.verticalAlign = "center";
        title.horizontalAlign = "center";
        title.sizePt = 26;
        title.fontFace = sets.get_font("g");
        title.fontColor = sets.get_color("blue");
        title.width = 600;
        title.height = 64;
        [title.x, title.y] = [340, 300];

        const tc = runtime.objects.text.createInstance(tmo, 0, 0);
        tc.text = "Актуальные кредитные условия";
        tc.verticalAlign = "center";
        tc.horizontalAlign = "left";
        tc.sizePt = 24;
        tc.fontFace = sets.get_font("gb");
        tc.fontColor = sets.get_color("black");
        tc.width = 600;
        tc.height = 32;
        [tc.x, tc.y] = [120, 400];

        const tv = runtime.objects.text.createInstance(tmo, 0, 0);
        tv.text = "Актуальные условия по вкладам";
        tv.verticalAlign = "center";
        tv.horizontalAlign = "left";
        tv.sizePt = 24;
        tv.fontFace = sets.get_font("gb");
        tv.fontColor = sets.get_color("black");
        tv.width = 600;
        tv.height = 32;
        [tv.x, tv.y] = [120, 600];

        [440, 510, 640, 710].forEach(y => {
            const line = runtime.objects.resource.createInstance(tmo, 640, y);
            line.setAnimation("red line");
            line.width = 1120;
        });

        const inputs = [];

        [[460, "credit"], [660, "vklad"]].forEach(elem => {
            const [y, type] = elem;
            const t = runtime.objects.text.createInstance(tmo, 120, y);
            t.text = "Сумма";
            t.verticalAlign = "center";
            t.horizontalAlign = "left";
            t.sizePt = 22;
            t.fontFace = sets.get_font("g");
            t.fontColor = sets.get_color("black");
            t.width = 120;
            t.height = 32;

            const p = type === "credit" ? game.make_credit() : game.make_vklad();
            const pro = game.get_special_c("procent") + (type === "credit" ? 2 : -2);

            const input = runtime.objects[`input_${type}`].createInstance(tmo, 260, y-10);
            [input.width, input.height] = [200, 32];
            inputs.push(input);

            input.addEventListener("change", (e)=> {
                const pp = +input.text;

                if (pp > p) {
                    input.text = `${p}`;
                } else if (pp < 0) {
                    input.text = "0";
                }
            });

            const pt = runtime.objects.text.createInstance(tmo, 500, y);
            pt.text = `Процент [b]${pro}%[/b] на срок [b]12 ходов[/b]`;
            pt.verticalAlign = "center";
            pt.horizontalAlign = "left";
            pt.sizePt = 22;
            pt.fontFace = sets.get_font("g");
            pt.fontColor = sets.get_color("black");
            pt.width = 500;
            pt.height = 32;

            const info = runtime.objects.resource.createInstance(tmo, 1080, y+80);
            info.setAnimation("info");

            new Button(info, ["spring"]);

            let infoShowed = false;
            let timer = 0;

            const text = {
                "credit" : `Размер возможного кредита зависит от доходов. В вашем случае максимально Вы можете одолжить [b]${p}[/b] вапов. Платить нужно каждый ход`,
                "vklad" : `Вы можете положить любую сумму на счет. Максимальный размер вклада в Вашем случае [b]${p}[/b] вапов. Деньги Вы получите по истечении срока вклада (12 ходов)`
            }[type];

            const b = runtime.objects.button.createInstance(tmo, 1080, y + 16);
            b.setAnimation("blue");

            new Button(b, ["spring"]);

            b.tapCallback = async () => {
                const v = Math.floor(+input.text/100)*100;

                inputs.forEach(elem => elem.isVisible = false);

                const desc1 = {
                    "credit" : `Вам отказано\nМинимальная сумма кредита составляет 1000 вапов`,
                    "vklad" : "Вам отказано\nМинимальная сумма вклада составляет 1000 вапов"
                }[type];

                const desc2 = {
                    "credit" : `Вам одобрен кредит на [b]12 ходов[/b] на сумму [b]${v}[/b] под ${pro}%`,
                    "vklad" : `Вам одобрен вклад на [b]12 ходов[/b] на сумму [b]${v}[/b] под ${pro}%`
                }[type];

                if (v < 1000) {
                    await transition.modal("message", {titleText: "Ответ банка", description: desc1, buttons: [{text: "Жаль...", tapCallback: async()=> {
                        inputs.forEach(elem => elem.isVisible = true);
                        await transition.modal_back();
                    }}]});
                } else {
                    if (type === "credit") {
                        game.add_credit(v);
                    } else {
                        game.add_vklad(v);
                    }
                    await transition.modal("message", {titleText: "Ответ банка", description: desc2, buttons: [{text: "Ура!", tapCallback: async() => await transition.modal_clear()}]});
                }
            }

            const bt = runtime.objects.text.createInstance(tmo, 0, 0);
            bt.text = type === "credit" ? "Запросить" : "Открыть";
            bt.horizontalAlign = "center";
            bt.verticalAlign = "center";
            bt.fontColor = sets.get_color("white");
            bt.fontFace = sets.get_font("g");
            bt.sizePt = 19;
            attach_to_object(bt, b);

            info.tapCallback = ()=> {
                if (infoShowed) return;
                timer = 5;
                infoShowed = true;
                info.change_activity(false);
                b.change_activity(false);

                const panel = runtime.objects.build_field.createInstance(tmo, info.x, info.y - 150);
                [panel.width, panel.height] = [232, 164];
                create_hierarchy(info, panel, {transformX: false,
	                transformY: false,
                    transformWidth: false,
                    transformHeight: false,
                    //transformAngle: true,
                    destroyWithParent: true});

                const t = runtime.objects.text.createInstance(tmo, 0, 0);
                t.text = text;
                t.horizontalAlign = "center";
                t.verticalAlign = "center";
                t.fontColor = sets.get_color("black");
                t.fontFace = sets.get_font("g");
                t.sizePt = 11;
                t.width = 220;
                t.height = 142;
                [t.x, t.y] = [panel.getBoundingBox().left + 6, panel.y + 15];
                create_hierarchy(panel, t);

                const id = add_ticker(info, ()=> {
                    timer -= runtime.dt;
                    if (timer <= 0) {
                        delete_ticker(id);
                        infoShowed = false;
                        panel.destroy();
                        info.change_activity(true);
                        b.change_activity(true);
                    }
                })
            }
        });


    }
}