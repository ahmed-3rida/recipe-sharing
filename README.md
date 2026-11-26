# Recipe Sharing (MMD 302 - Project 7)

## Idea
A recipe website where visitors browse recipes, rate them and leave reviews, and the admin manages recipes, categories and reviews.
Built with HTML, CSS, JavaScript (front end), Node.js + Express (back end) and MySQL (database).

## Team members and roles
| Member | Role |
|--------|------|
| Ahmed Salman | Core backend: Express server, middleware, CRUD for recipes and ingredients, and 404 handling |
| Noran Mohamed | Database: `database/schema.sql`, tables, relations, and sample data |
| يارا السيد (Yara El-Sayed) | Reviews and `/stats`: `POST /reviews` validation and `COUNT`/`SUM`/`AVG` statistics |
| دميانه امير (Demiana Amir) | User pages: home, recipes list, recipe details and servings control; fetch requests |
| محمد عبدالنبي (Mohamed Abdelnaby, team leader) | Admin pages, CSS, Postman collection, and README |

## How to run
1. Install Node.js and XAMPP. Start MySQL from the XAMPP control panel (Apache is not needed).
2. Create the database: open phpMyAdmin (http://localhost/phpmyadmin) -> **Import** -> choose `database/schema.sql` -> Go.
   (Or in a terminal: `mysql -u root < database/schema.sql`.)
3. Install and start the server:
   ```
   cd backend
   npm install
   npm start          # or: npm run dev   (nodemon restarts on every change)
   ```
4. Open the website: http://localhost:3000
   Admin side: http://localhost:3000/admin/ (its link is not in the user navigation bar).

If your MySQL has a password or another port, edit `backend/db.js` or set the environment variables
`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.

## Folder structure
```
frontend/        user pages (index, recipes, recipe, rate, my-reviews, about) + css/ js/ images/
frontend/admin/  admin pages (dashboard, recipes, reviews, categories, messages)
backend/         index.js (server, routes, middleware), db.js (MySQL connection), package.json
database/        schema.sql (CREATE TABLE + sample INSERT rows)
postman/         collection.json (all endpoints)
```

## Database tables
`categories`, `recipes`, `ingredients`, `recipe_ingredients` (many-to-many), `reviews`, `messages`.
One category has many recipes; recipes and ingredients are many-to-many; one recipe has many reviews.

## API endpoints
- Recipes: `GET /recipes` (filters `?q= &category= &max_time= &min_rating=`), `GET /recipes/:id`, `POST /recipes`, `PUT /recipes/:id`, `DELETE /recipes/:id`
- Extra: `GET /recipes/:id/ingredients`
- Reviews: `GET /reviews` (`?search= &status=`), `GET /reviews/:id`, `POST /reviews`, `PATCH /reviews/:id/status`, `DELETE /reviews/:id`
- Categories: `GET /categories`, `POST /categories`, `PUT /categories/:id`, `DELETE /categories/:id`
- Messages: `GET /messages`, `POST /messages`, `PATCH /messages/:id`, `DELETE /messages/:id`
- Statistics: `GET /stats`
- Helper for the admin ingredient list: `GET /ingredients`, `POST /ingredients`
- Any other route: `404 {"error": "Route not found"}`

## Extra features
- User: servings control on the details page recalculates the ingredient amounts.
- Admin: add ingredients to a recipe from a list with amounts (many-to-many).

## Postman
Import `postman/collection.json` (variable `baseUrl = http://localhost:3000`) and run the collection with the server running.


## Images
Recipe photos are real photos from Wikimedia Commons, saved locally (works offline). See IMAGE_CREDITS.md.
