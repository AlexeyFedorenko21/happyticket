import { game } from './general.js';

export default class gEvents {
    static runtime;
    static config;

    static pE = -1;

    static async init(runtime) {
        gEvents.runtime = runtime;
        gEvents.config = await runtime.assets.fetchJson("./files/events.json");
    }

    static get_p(a) {
        return Math.floor(Math.random()*a);
    }

    constructor() {
        let nE = -1;
        do {
            nE = gEvents.get_p(gEvents.config.events.length)
        } while (nE === gEvents.pE);

        gEvents.pE = nE; // Чтобы не повторялось предыдущее событие

        const e = gEvents.config.events[nE];

        if (e.chosen) {
            const variants = e.variants;
            const vars = [];

            for (let i = 0; i < variants.length; i++) {
                let answer = variants[i].answer;
                answer += `\n[color=#FF2F1F]${variants[i].effect.text}[/color] `;
                if (variants[i].effect.now) {
                    if (variants[i].effect.condition) {
                        const v = variants[i].effect.condition[1];
                        const cv = gEvents.get_p(v[1]) + Math.abs(v[0]);
                        answer += `[color=#FF2F1F]${cv}%[/color]`;
                        const condition = [];
                        const states = [];
                        condition.push([variants[i].effect.condition[0], cv*Math.sign(v[0])/100]);
                        vars.push({
                            answer: answer,
                            condition: condition,
                            states: states,
                            money: variants[i].effect.money,
                            now: true
                        })
                    } else {
                        vars.push({
                            answer: answer,
                            now: true,
                            money: variants[i].effect.money
                        })
                    }
                } else {
                    const pv = gEvents.get_p(100) + 1;
                    let choice = "two";
                    for (const type in variants[i].effect.random) {
                        if (pv <= variants[i].effect.random[type]) {
                            choice = type;
                            console.log(choice)
                            break;
                        }
                    }
                    let end = variants[i].effect[choice].end;

                    const states = [];
                    const condition = [];
                    const moves = gEvents.get_p(variants[i].effect.moves[1]) + variants[i].effect.moves[0];

                    if (variants[i].effect[choice]?.effect?.states) {
                        const v = variants[i].effect[choice].effect.states[1];
                        const cv = gEvents.get_p(v[1]) + Math.abs(v[0]);
                        end += `[b]${cv}%![/b]`;
    
                        states.push([variants[i].effect[choice].effect.states[0], cv*Math.sign(v[0])/100]);
                        

                        console.log(vars[vars.length-1])
                    }

                    vars.push({
                        answer: answer,
                        states: states,
                        condition: condition,
                        now: false,
                        moves: moves,
                        end: end
                    })
                }
            } 

            return {
                question: e.question,
                type: "trigger_events",
                variants: vars
            }
        }

        let description = e.description;
        let end = "";

        const moves = gEvents.get_p(e.moves[1]) + e.moves[0];

        let endTitle = "";

        const states = [];
        const conditions = [];

        // Если есть эффекты
        if (e.effects) {
            endTitle = e.end;

            const effect = e.effects[gEvents.get_p(e.effects.length)];

            if (effect.states) {
                for (let i = 0; i < effect.states.length; i++) {
                    const estate = effect.states[i];
                    const state = {};

                    const p = gEvents.get_p(estate.value[1]) + Math.abs(estate.value[0]);
                    description += " " + estate["text"] + `[b]${p}%[/b]!`;
                    state["value"] = [];
                    for (let j = 0; j < estate["type"].length; j++) {
                        state["value"].push([estate["type"][j], p*Math.sign(estate.value[0])/100])
                    }
                    state["id"] = Symbol();
                    states.push(state);
                    

                    end += estate["end"];
                }
            } 
            
            if (effect.conditions) {
                for (let i = 0; i < effect.conditions.length; i++) {
                    const estate = effect.conditions[i];
                    const state = {};

                    const p = gEvents.get_p(estate.value[1]) + Math.abs(estate.value[0]);
                    console.log(p);

                    state["value"] = [];
                    let tax_procent = false;
                    for (let j = 0; j < estate["type"].length; j++) {
                        if (estate["type"][j] === "tax" || estate["type"][j] === "procent") {
                            tax_procent = estate["type"][j];
                        }
                        state["value"].push([estate["type"][j], p*Math.sign(estate.value[0])/100]);
                    }

                    let changeP = `${p}%`;
                    if (tax_procent) {
                        const v = game.get_cvalue(tax_procent);
                        changeP =  `${Math.round((v*p/100)*10)/10} б.п.`;
                    }
                    description += " " + estate["text"] + `[b]${changeP}[/b]!`;

                    state["id"] = Symbol();
                    conditions.push(state);
                    

                    end += estate["end"];
                }
            }
        }

        const triggers = [];

        if (e?.triggers) {
            endTitle = e.end.title;
            end = e.end.description;

            for (const key in e.triggers) {
                triggers.push([key, e.triggers[key]]);
            }
        }


        return {
            title: e.title,
            description: description,
            af: e.af,
            states: states,
            conditions: conditions,
            triggers: triggers,
            end: {
                title: endTitle,
                description: end
            },
            needEnd : e["need-end"] ?? true,
            moves: moves
        }
    }

    // Вызвать событие с триггером
    static new_trigger_event(type) {
        const p = gEvents.get_p(100) + 1;

        const e = gEvents.config["trigger_events"][type];

        if (e.p > p) return null;

        const variants = e.variants;

        const vars = [];

        for (let i = 0; i < variants.length; i++) {
            let answer = variants[i].answer;
            answer += `\n[color=#FF2F1F]${variants[i].effect.text}[/color] `;
            if (variants[i].effect.now) {
                if (variants[i].effect.condition) {
                    const v = variants[i].effect.condition[1];
                    const cv = gEvents.get_p(v[1]) + Math.abs(v[0]);
                    answer += `[color=#FF2F1F]${cv}%[/color]`;
                    const condition = [];
                    const states = [];
                    condition.push([variants[i].effect.condition[0], cv*Math.sign(v[0])/100]);
                    vars.push({
                        answer: answer,
                        condition: condition,
                        states: states,
                        now: true
                    })
                }
            } else {
                const pv = gEvents.get_p(100) + 1;
                let choice = "two";
                for (const type in variants[i].effect.random) {
                    if (pv <= variants[i].effect.random[type]) {
                        choice = type;
                        console.log(choice)
                        break;
                    }
                }
                let end = variants[i].effect[choice].end;

                const states = [];
                const condition = [];
                const moves = gEvents.get_p(variants[i].effect.moves[1]) + variants[i].effect.moves[0];

                if (variants[i].effect[choice]?.effect?.states) {
                    const v = variants[i].effect[choice].effect.states[1];
                    const cv = gEvents.get_p(v[1]) + Math.abs(v[0]);
                    end += `[b]${cv}%![/b]`;
  
                    states.push([variants[i].effect[choice].effect.states[0], cv*Math.sign(v[0])/100]);
                    

                    console.log(vars[vars.length-1])
                }

                vars.push({
                    answer: answer,
                    states: states,
                    condition: condition,
                    now: false,
                    moves: moves,
                    end: end
                })
            }
        }

        return {
           question: e.question,
           variants: vars,
           type: "trigger_events"
        }
    }
}