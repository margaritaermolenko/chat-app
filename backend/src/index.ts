import express from "express";
import path from 'path';
import fs from 'fs/promises';
import sharp from 'sharp';
import crypto from 'crypto';
import multer from "multer";
import { Pool } from "pg";

const uploadPath = path.join(process.cwd(), "uploads");
const upload = multer({
  dest: uploadPath,
  limits: {fileSize: 5 * 1024 * 1024}
});
const sha256 =(buf: Buffer) => crypto.createHash('sha256').update(buf).digest("hex");

require("dotenv").config();
const PORT = process.env.PORT;

const app = express();

// Для JSON запросов
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || ''),
  database: process.env.DB_NAME,
  user: process.env.DB_USER ,
  password: process.env.DB_PASSWORD
});

const init = () => {
	return new Promise((resolve, reject) => {
		pool
			.connect()
			.then(async () => {
				async function initDB() {
					// 1) расширения
					await pool.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
					await pool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);

					// 2) если uuid_generate_v4() нет — создаём совместимую обёртку на gen_random_uuid()
					await pool.query(`
				  DO $DO$
				  BEGIN
				    IF NOT EXISTS (
				      SELECT 1
				      FROM pg_proc p
				      JOIN pg_namespace n ON n.oid = p.pronamespace
				      WHERE p.proname = 'uuid_generate_v4'
				        AND n.nspname = 'public'
				        AND pg_get_function_identity_arguments(p.oid) = ''
				    ) THEN
				      CREATE OR REPLACE FUNCTION public.uuid_generate_v4()
				      RETURNS uuid
				      LANGUAGE sql
				      IMMUTABLE
				      AS $f$ SELECT gen_random_uuid(); $f$;
				    END IF;
				  END
				  $DO$;
				`);

					// 3) таблицы
					await pool.query(`
				  CREATE TABLE IF NOT EXISTS public.users (
				    uuid        uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
				    username    varchar(15) NOT NULL UNIQUE,
				    created_at  timestamptz  NOT NULL DEFAULT now(),
				    updated_at  timestamptz  NOT NULL DEFAULT now(),
				    avatar      varchar(255)
				  );
				`);

					await pool.query(`
				  CREATE TABLE IF NOT EXISTS public.messages (
				    uuid         uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
				    content      text        NOT NULL,
				    author_uuid  uuid        NULL,
				    created_at   timestamptz NOT NULL DEFAULT now(),
				    updated_at   timestamptz NOT NULL DEFAULT now()
				  );
				`);

					// 4) FK если ещё нет
					await pool.query(`
				  DO $DO$
				  BEGIN
				    IF NOT EXISTS (
				      SELECT 1
				      FROM pg_constraint
				      WHERE conname = 'messages_author_uuid_fkey'
				    ) THEN
				      ALTER TABLE public.messages
				        ADD CONSTRAINT messages_author_uuid_fkey
				        FOREIGN KEY (author_uuid) REFERENCES public.users (uuid);
				    END IF;
				  END
				  $DO$;
				`);

					// 5) функция + триггеры updated_at
					await pool.query(`
				  CREATE OR REPLACE FUNCTION public.set_updated_at()
				  RETURNS trigger
				  LANGUAGE plpgsql
				  AS $fn$
				  BEGIN
				    NEW.updated_at := now();
				    RETURN NEW;
				  END
				  $fn$;
				`);

					await pool.query(
						`DROP TRIGGER IF EXISTS set_users_updated_at    ON public.users;`
					);
					await pool.query(
						`DROP TRIGGER IF EXISTS set_messages_updated_at ON public.messages;`
					);

					await pool.query(`
				  CREATE TRIGGER set_users_updated_at
				  BEFORE UPDATE ON public.users
				  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
				`);

					await pool.query(`
				  CREATE TRIGGER set_messages_updated_at
				  BEFORE UPDATE ON public.messages
				  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
				`);
				}

				await initDB();

				return resolve(true);
			})
			.catch(() => reject());
	});
};


app.get('/user', async(req, res) => {
  try{
    const { username } = req.query;
    const BASE_URL = process.env.BASE_URL;

    if (!username) {
      // Если username не передан - возвращаем всех пользователей
      const {rows: users} = await pool.query(`SELECT * FROM users`); 
      const usersWithAbsoluteAvatarPath = users.map((user) => ({
        ...user,
        avatar: user.avatar ? `${BASE_URL}${user.avatar}` : null,
      }));
      return res.status(200).json({ users: usersWithAbsoluteAvatarPath });
    }

    console.log('Looking for user:', username);

    // СНАЧАЛА пытаемся найти пользователя
    const {rows: users} = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]); 

    if (users.length > 0) {
      // Если пользователь найден - возвращаем его
      console.log('User found:', users[0]);
      const user = {
        ...users[0],
        avatar: users[0].avatar ? `${BASE_URL}${users[0].avatar}` : null,
      };
      return res.status(200).json({ user, status: 'existing' });
    }

    // ЕСЛИ ПОЛЬЗОВАТЕЛЯ НЕТ - СОЗДАЕМ ЕГО
    console.log('User not found, creating new user:', username);
    
    const {rows: newUser} = await pool.query(
      `INSERT INTO users(username) VALUES($1) RETURNING *`, 
      [username]
    );

    console.log('New user created successfully:', newUser[0]);

    const user = {
      ...newUser[0],
      avatar: newUser[0].avatar ? `${BASE_URL}${newUser[0].avatar}` : null,
    };

    return res.status(200).json({ user, status: 'created' });
   
  } catch(error: any){
    console.error('Error in GET /user:', error);
    res.status(400).send(error.message);
  }
});


app.post('/user', upload.single("avatar"), async(req, res) => {

  try{
    const {username} = req.body;
    
    if (!username) {
      throw new Error('USERNAME IS REQUIRED');
    }
    
    const {rows: users} = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]); 

    if (users.length>0) throw new Error('SUCH USERNAME IS TAKEN');

    let pathForDB = null;

    if (req.file) {
      const {path: tmpPath} = req.file;
   
      const buf = await fs.readFile(tmpPath);
      const hash = sha256(buf);
      const fileName = `user_${username}_${hash}.webp`;
      const finalPath = path.join(uploadPath, fileName);

      await sharp(buf).resize(512).webp({quality: 95}).toFile(finalPath);
      await fs.rm(tmpPath, {force: true});

      pathForDB = `/uploads/${fileName}`;
    }

    await pool.query(`INSERT INTO users(username, avatar) VALUES($1, $2)`, [username, pathForDB]);

    const {rows: createdUser} = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]); 

    res.status(200).json({ user: createdUser[0] });
  } catch(error: any){
    console.error('Error in POST /user:', error);
    res.status(400).send(error.message);
  }
});


app.patch('/user', upload.single("avatar"), async(req, res) => {
  try {
    const {username} = req.body;

    const {rows: users} = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]); 
   
    if (users.length === 0) throw new Error('User not found');
    
    let pathForDB = null;
    if (req.file) {
      const {path: tmpPath} = req.file;
      const buf = await fs.readFile(tmpPath);
      const hash = sha256(buf);
      const fileName = `user_${username}_${hash}.webp`;
      const finalPath = path.join(uploadPath, fileName);

      await sharp(buf).resize(512).webp({quality: 95}).toFile(finalPath);
      await fs.rm(tmpPath, {force: true});

      pathForDB = `/uploads/${fileName}`;
    }

    await pool.query(`UPDATE users SET avatar = $1 WHERE username = $2`, [pathForDB, username]);

    const {rows: updatedUsers} = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]);
    
    res.status(200).json({ user: updatedUsers[0] });
  } catch(error: any){
    res.status(400).send(error.message);
  }
});

// ✅ DELETE AVATAR
app.delete('/user', async (req, res) => {
  try {
    const username = req.query.username;
    if (!username) return res.status(400).json({ error: 'USERNAME IS REQUIRED' });

    const { rows } = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

    const user = rows[0];

    if (user.avatar) {
      const avatarPath = path.join(process.cwd(), user.avatar);
      try {
        await fs.rm(avatarPath, { force: true });
        console.log(`🗑 Deleted file: ${avatarPath}`);
      } catch (error: any) {
        console.warn('⚠️ Failed to delete avatar file:', error.message);
      }
    }

    await pool.query(`UPDATE users SET avatar = NULL WHERE username = $1`, [username]);
    res.status(200).json({ message: 'Avatar deleted' });
  } catch (err) {
    console.error('❌ Error deleting avatar:', err);
    res.status(500).json({ error: 'Server error' });
  }
});




app.get('/messages', async(req, res) => {
  try{
    console.log('GET /messages called');
    const BASE_URL = process.env.BASE_URL || 'http://localhost';
    
    const {rows: messages} = await pool.query(`
      SELECT messages.uuid AS uuid,
      messages.content AS content,
      messages.created_at AS created_at,
      messages.updated_at AS updated_at,
      users.username AS username,
      users.avatar AS avatar,
      CASE WHEN messages.created_at = messages.updated_at THEN 'false' ELSE 'true' END AS was_edited
      FROM messages LEFT JOIN users ON users.uuid = messages.author_uuid
      ORDER BY messages.created_at ASC
    `); 

    console.log(`Found ${messages.length} messages`);

    // Добавляем полный URL к аватарам
    const messagesWithAbsoluteAvatarPath = messages.map((message) => ({
      ...message,
      avatar: message.avatar ? `${BASE_URL}${message.avatar}` : null,
    }));

    res.status(200).json({messages: messagesWithAbsoluteAvatarPath});
  } catch(error: any){
    console.error('Error in GET /messages:', error);
    res.status(400).json({ error: error.message });
  }
})

app.post('/messages', async(req, res) => {
  try{
    const {content, username} = req.body;
    
    
    if (content) {
      const hasEmoji = /\p{Emoji}/u.test(content);
      console.log('Contains emoji:', hasEmoji);
      console.log('First 5 chars:', content.substring(0, 5));
    }

    if (!username || username.length === 0) throw new Error('SUCH USER DOES NOT EXIST');
    if (!content) throw new Error('NOT CONTENT PROVIDED');

    const {rows: users} = await pool.query(`SELECT * FROM users WHERE username = $1`, [username]);

    if (users.length === 0) throw new Error('USER NOT FOUND');

    await pool.query(`INSERT INTO messages(content, author_uuid) VALUES($1, $2)`, [content, users[0].uuid]);

    const {rows: messages} = await pool.query(`SELECT * FROM messages WHERE author_uuid = $1 ORDER BY created_at DESC`, [users[0].uuid]);

    console.log('Message saved successfully');
    console.log('Saved message:', messages[0]);

    res.status(200).json({message: messages[0]});
  } catch(error: any){
    console.error('Error in POST /messages:', error);
    res.status(400).json({ error: error.message });
  }
})

// === DELETE MESSAGE ===
app.delete('/messages/:uuid', async (req, res) => {
  try {
    const { uuid } = req.params;
    console.log('DELETE /messages/:uuid called with uuid:', uuid);
    
    const result = await pool.query(
      `DELETE FROM messages WHERE uuid = $1 RETURNING *`,
      [uuid]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }

    res.status(200).json({ success: true, deletedMessage: result.rows[0] });
  } catch (err: any) {
    console.error('DELETE /messages/:uuid error:', err);
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// === PATCH MESSAGE (для редактирования) ===
app.patch('/messages/:uuid', async (req, res) => {
  try {
    const { uuid } = req.params;
    const { content } = req.body;
    
    console.log('PATCH /messages/:uuid called with uuid:', uuid, 'content:', content);
    
    if (!content) {
      return res.status(400).json({ error: 'CONTENT IS REQUIRED' });
    }

    const result = await pool.query(
      `UPDATE messages SET content = $1, updated_at = NOW() WHERE uuid = $2 RETURNING *`,
      [content, uuid]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }

    res.status(200).json({ message: result.rows[0] });
  } catch (err: any) {
    console.error('PATCH /messages/:uuid error:', err);
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});



init().then(() => {
  app.listen(PORT, async () => {
    console.log("APP IS RUNNING ON PORT: " + PORT);
  });
});


