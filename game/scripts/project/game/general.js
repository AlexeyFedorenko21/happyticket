/*
    Здесь все наполнение главного экрана, который игрок видит при заходе в игру
    Две основные функции:
    1. Переход в игру - game.js
    2. Переход в таблицу лидеров - leaderboard.js
*/

import { attach_to_object } from '../utilities/utilities.js';
import Button from '../utilities/buttons.js';
import { errorManager, sets, transition, add_ticker } from '../main.js';
import { Game } from './game.js';

export let general = null;
export let game = null;

runOnStartup(async runtime => {
    general = new General(runtime);
});

class General {
    runtime = null;
    layers = [];

    constructor(runtime) {
        this.runtime = runtime;
    }

    async create_window(layers) {
        this.layers = layers;
        this.create_buttons();
        this.create_objects();
    }

    // Создать кнопки
    create_buttons() {
        const [, ,,t] = this.layers;
        const runtime = this.runtime;

        const btn1 = runtime.objects.button.createInstance(t, 430, 700);
        btn1.setAnimation("general");
        new Button(btn1, ['spring']);

        btn1.tapCallback = async ()=> {
            game = new Game(runtime);
        }

        const bt1 = runtime.objects.text.createInstance(t, 0, 0);
        bt1.text = "Начать игру";
        bt1.verticalAlign = "center";
        bt1.horizontalAlign = "center";
        bt1.fontColor = sets.get_color("black");
        bt1.fontFace = sets.get_font("gb");
        bt1.sizePt = 24;
        attach_to_object(bt1, btn1);


        const btn2 = runtime.objects.button.createInstance(t, 430, 890);
        btn2.setAnimation("general");
        new Button(btn2, ['spring']);

        btn2.tapCallback = async ()=> {
            await transition.main("leaderboard");
        }

        const bt2 = runtime.objects.text.createInstance(t, 0, 0);
        bt2.text = "Таблица лидеров";
        bt2.verticalAlign = "center";
        bt2.horizontalAlign = "center";
        bt2.fontColor = sets.get_color("black");
        bt2.fontFace = sets.get_font("gb");
        bt2.sizePt = 24;
        attach_to_object(bt2, btn2);
    }

    // Создать движ
    create_objects() {
        const [b, m,to,] = this.layers;
        const runtime = this.runtime;

        const back = runtime.objects.background.createInstance(b, 960, 540);

        const trees = {
            "tree 1" : [[720, 520], [1840, 540]],
            "tree 2" : [[120, 530], [1010, 540]],
            "bush 1" : [[255, 565], [580, 565], [1630, 570]]
        };

        for (const an in trees) {
            trees[an].forEach(pos => {
                const tree = runtime.objects.tree.createInstance(to, pos[0], pos[1]);
                tree.setAnimation(an);
            })
        }

        const train = runtime.objects.train.createInstance(m, 2230, 530);
        add_ticker(train, ()=> {
            const dx = 4*(runtime.dt/0.016);
            train.x -= dx;

            if (train.x < -600) {
                train.x = 2230;
            }
        })

        const waterfall = runtime.objects.waterfall.createInstance(to, 1314, 910);

    }
}