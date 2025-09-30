export default class ErrorManager {
    errs = [];

    // Обработка ошибок
    handle(info, err) {
        this.errs.push({info: info, err: err});
        console.error(err);
    }
}