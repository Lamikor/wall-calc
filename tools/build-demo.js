// Демонстрація без сервера: копія client/, де замість сервера працює DemoApi
const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), out = path.join(root, 'demo');
fs.cpSync(path.join(root, 'client'), out, { recursive: true });
const page = fs.readFileSync(path.join(root, 'client', 'index.html'), 'utf8').replace('<html lang="uk">', '<html lang="uk" data-demo="1">').replace('</title>', '</title>\n<meta name="description" content="Калькулятор стін для України: конструктор шарів із 3D-розрізом, план будинку з поверхами, розпізнавання плану за фото, обведення стін і вікон за фото, кількість матеріалів, вартість, опір теплопередачі стін за ДБН В.2.6-31:2021, ціни з CSV, експорт в Excel. Навчальний проєкт, демонстрація без сервера.">');
fs.writeFileSync(path.join(out, 'index.html'), page); console.log('demo/ готово');
