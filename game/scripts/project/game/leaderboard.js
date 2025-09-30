/*
    Здесь представлена таблица лидеров
*/

import { requester, transition, sets, add_ticker, delete_ticker, errorManager } from '../main.js';
import { attach_to_object, create_hierarchy } from '../utilities/utilities.js';
import Button from '../utilities/buttons.js';
import Scroll from '../utilities/scrolls.js';

export let leaderboard = null;

runOnStartup(async runtime => {
    leaderboard = new Leaderboard(runtime);
})

class Leaderboard {

    runtime = null;
    layers = [];

    onError = false; // Была ли ошибка при запросе


    player = []; // Массив всех попыток игрока
    leaders = []; // Массив первых 100 игроков

    /*
        Попытка - {name: "строка", moves: число, money: число}
    */

    constructor(runtime) {
        this.runtime = runtime;
    }

    async create_window(layers) {
        this.layers = layers;

        this.refresh();

        await this.get_leaderboard();

        this.create_leaders();
        this.create_top();
        this.create_bottom();
    }

    // Очистка состояния
    refresh() {
        this.player = [];
        this.leaders = [];
        this.onError = false;
    }

    // Запрос к базе данных
    async get_leaderboard() {
        const response = await requester.get_leaderboard();
        if (response === null) {
            this.onError = true;
        } else {
            this.player = response["player"] ?? [];
            this.leaders = response["leaders"] ?? [];
        }
        return;
    }

    // Создаем лидеров
    create_leaders() {
        const [,,to,] = this.layers;
        const runtime = this.runtime;
        if (this.leaders.length === 0) {
            const text = runtime.objects.text.createInstance(to, 0, 0);
            text.text = this.onError ? "Кажется, произошла ошибка\nУже разбираемся!" : "Кажется, ты можешь стать первым!";
            text.verticalAlign = "center";
            text.horizontalAlign = "center";
            text.fontFace = sets.get_font("gb");
            text.fontColor = sets.get_color("grey");
            text.sizePt = 36;
            text.width = 1000;
            text.height = 300;
            [text.x, text.y] = [460, 490];
            return;
        }

        const viewport = runtime.layout.getLayer(to).getViewport();
		const scroll = new Scroll({
			runtime,
			layer: runtime.layout.getLayer(to),
			axis: "y",
			screenSize: this.player.length !== 0 ? 880 : 1080,
			b_wheel: true,
		});

        const field = runtime.objects.leader_field.createInstance(to, 960, 190);
        field.width = 1960;

        field.set_bottom = () => {
			const panelBBox1 = field.getBoundingBox();
			field.bottom = panelBBox1.bottom + 32;
		}
			
		field.startY = field.y;
		field.startYForScroll = field.y;

        const items = [];

        // Карта
        const map = {
            name: 218,
            moves: 650, 
            money: 1070, 
        }

        for (let i = 0; i < this.leaders.length; i++) {
            const y = 295 + 120*i;
            for (const desc in this.leaders[i]) {
                if (!map[desc]) continue;
                const text = runtime.objects.text.createInstance(to, map[desc], y);
                text.text = `${this.leaders[i][desc]}` + (desc === "money" ? " ВАП" : "");
                text.verticalAlign = "center";
                text.horizontalAlign = desc === "name" ?  "left" : "center";
                text.fontColor = sets.get_color("black");
                text.fontFace = sets.get_font("gb");
                text.sizePt = 24;
                text.width = desc === "name" ? 440 : 260;
                text.height = 80;
                items.push(text);
            }

            const place = runtime.objects.leaderboard.createInstance(to, 1620, y + 43);
            place.setAnimation("place");
            items.push(place);

            const ptext = runtime.objects.text.createInstance(to, 0, 0);
            ptext.text = `${i+1}`;
            ptext.verticalAlign = "center";
            ptext.horizontalAlign = "center";
            ptext.fontColor = sets.get_color("white");
            ptext.fontFace = sets.get_font("gb");
            ptext.sizePt = 20;
            attach_to_object(ptext, place);
            ptext.x += 2;

            if (i !== this.leaders.length-1) {
                const line = runtime.objects.leaderboard.createInstance(to, 960, place.getBoundingBox().bottom + 4);
                line.setAnimation("line");
                line.width = 2000;
                items.push(line);
            } else {
                field.height = place.getBoundingBox().bottom + 16 - field.y;
            }
        } 

        items.forEach(elem => {
            create_hierarchy(field, elem);
        });

        const units = [field];

        field.startHeight = field.height;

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

    // Создаем шапку
    create_top() {
        const [,,to,t] = this.layers;
        const runtime = this.runtime;

        const top = runtime.objects.leaderboard.createInstance(t, 960, 84);
        top.setAnimation("top");

        const topLine = runtime.objects.color.createInstance(t, -40, 190);
        [topLine.width, topLine.height] = [2000, 90];
        topLine.colorRgb = [1, 47/255, 31/255];

        // Карта верхний заголовков
        const titleMap = [
            {
                text : "Количество\nходов",
                pos: [780, 222] 
            },
            {
                text : "Количество\nнакоплений",
                pos: [1200, 222]
            },
            {
                "text" : "Место\nв рейтинге",
                pos: [1620, 222]
            }
        ];

        // Создаем шапку
        titleMap.forEach(obj => {
            const title = runtime.objects.leaderboard.createInstance(t, ...obj.pos);
            title.setAnimation("title");

            const text = runtime.objects.text.createInstance(t, 0, 0);
            text.text = obj.text;
            text.verticalAlign = "center";
            text.horizontalAlign = "center";
            text.fontColor = sets.get_color("white");
            text.fontFace = sets.get_font("g");
            text.sizePt = 17;
            attach_to_object(text, title);
        });

        const topMask = runtime.objects.mask.createInstance(to, -40, -20);
        [topMask.width, topMask.height] = [2000, topLine.getBoundingBox().bottom - topMask.y];
        topMask.blendMode = "destination-out";

        const btn = runtime.objects.button.createInstance(t, 120, 60);
        btn.setAnimation("back");
        new Button(btn, ["spring"]);

        btn.tapCallback = async ()=> {
            await transition.main("general");
        }
        
    }

    // Создаем подвал
    create_bottom() {
        const [,,to,t] = this.layers;
        const runtime = this.runtime;

        if (this.player.length === 0) return;

        const bottomLine = runtime.objects.color.createInstance(t, -40, 920);
        [bottomLine.width, bottomLine.height] = [2000, 200];
        bottomLine.colorRgb = [1, 47/255, 31/255];

        const bottomMask = runtime.objects.mask.createInstance(to, -40, 920);
        [bottomMask.width, bottomMask.height] = [2000, 1100 - bottomMask.y];
        bottomMask.blendMode = "destination-out";

        const title = runtime.objects.leaderboard.createInstance(t, 360, 952);
        title.setAnimation("title");
        title.width *= 1.5;

        const text = runtime.objects.text.createInstance(t, 0, 0);
        text.text = "Ваша лучшая попытка";
        text.verticalAlign = "center";
        text.horizontalAlign = "center";
        text.fontColor = sets.get_color("white");
        text.fontFace = sets.get_font("g");
        text.sizePt = 17;
        attach_to_object(text, title);

        // Карта
        const map = {
            name: 218,
            moves: 650, 
            money: 1070, 
            place: 1485
        }

        for (const desc in this.player[0]) {
            const text = runtime.objects.text.createInstance(t, map[desc], 990);
            text.text = `${this.player[0][desc]}` + (desc === "money" ? " у.е." : "");
            text.verticalAlign = "center";
            text.horizontalAlign = desc === "name" ?  "left" : "center";
            text.fontColor = sets.get_color("white");
            text.fontFace = sets.get_font("gb");
            text.sizePt = 24;
            text.width = desc === "name" ? 440 : 260;
            text.height = 80;
        }
    }
}