package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	_ "modernc.org/sqlite"
)

type User struct {
	ID        int64     `json:"id"`
	Username  string    `json:"username"`
	CreatedAt time.Time `json:"createdAt"`
}

type UserRepository struct{ db *sql.DB }

type Group struct {
	ID        int64     `json:"id"`
	Name      string    `json:"name"`
	Code      string    `json:"code"`
	CreatedAt time.Time `json:"createdAt"`
}

type Server struct {
	users    *UserRepository
	sessions map[string]int64
	mu       sync.RWMutex
}

func main() {
	databasePath := os.Getenv("DAILY_QUESTER_DB")
	if databasePath == "" {
		databasePath = "dailyquester.db"
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	db, err := sql.Open("sqlite", databasePath)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	repository := &UserRepository{db: db}
	if err := repository.migrate(); err != nil {
		log.Fatal(err)
	}
	server := &Server{users: repository, sessions: make(map[string]int64)}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", server.health)
	mux.HandleFunc("/api/auth/register", server.register)
	mux.HandleFunc("/api/auth/login", server.login)
	mux.HandleFunc("/api/profile", server.profile)
	mux.HandleFunc("/api/admin/users", server.listUsers)
	mux.HandleFunc("/api/groups", server.groups)
	mux.HandleFunc("/api/groups/join", server.joinGroup)
	mux.HandleFunc("/api/groups/", server.groupResource)
	// Serve the static frontend from the same process during local development.
	mux.Handle("/", http.FileServer(http.Dir(".")))
	log.Printf("Daily Quester API listening on http://localhost:%s", port)
	log.Fatal(http.ListenAndServe(":"+port, withMiddleware(mux)))
}

func (r *UserRepository) migrate() error {
	_, err := r.db.Exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS memberships (user_id INTEGER NOT NULL, group_id INTEGER NOT NULL, UNIQUE(user_id, group_id)); CREATE TABLE IF NOT EXISTS group_quests (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 10, completed_by INTEGER, completed_at DATETIME);`)
	return err
}

func (r *UserRepository) createUser(username, passwordHash string) (User, error) {
	result, err := r.db.Exec("INSERT INTO users (username, password_hash) VALUES (?, ?)", username, passwordHash)
	if err != nil {
		return User{}, err
	}
	id, err := result.LastInsertId()
	if err != nil {
		return User{}, err
	}
	return r.findUserByID(id)
}

func (r *UserRepository) findUserByUsername(username string) (User, string, error) {
	var user User
	var passwordHash string
	err := r.db.QueryRow("SELECT id, username, password_hash, created_at FROM users WHERE username = ?", username).Scan(&user.ID, &user.Username, &passwordHash, &user.CreatedAt)
	return user, passwordHash, err
}

func (r *UserRepository) findUserByID(id int64) (User, error) {
	var user User
	err := r.db.QueryRow("SELECT id, username, created_at FROM users WHERE id = ?", id).Scan(&user.ID, &user.Username, &user.CreatedAt)
	return user, err
}

func (r *UserRepository) listUsers() ([]User, error) {
	rows, err := r.db.Query("SELECT id, username, created_at FROM users ORDER BY id DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	users := []User{}
	for rows.Next() {
		var user User
		if err := rows.Scan(&user.ID, &user.Username, &user.CreatedAt); err != nil {
			return nil, err
		}
		users = append(users, user)
	}
	return users, rows.Err()
}

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	var input struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Username = strings.TrimSpace(input.Username)
	if len(input.Username) < 3 || len(input.Username) > 30 {
		writeError(w, http.StatusBadRequest, "username must be between 3 and 30 characters")
		return
	}
	if len(input.Password) < 8 {
		writeError(w, http.StatusBadRequest, "password must be at least 8 characters")
		return
	}
	passwordHash, err := hashPassword(input.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not secure password")
		return
	}
	user, err := s.users.createUser(input.Username, passwordHash)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unique") {
			writeError(w, http.StatusConflict, "username is already taken")
			return
		}
		writeError(w, http.StatusInternalServerError, "could not create profile")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"user": user, "token": s.createSession(user.ID)})
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	var input struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	user, storedHash, err := s.users.findUserByUsername(strings.TrimSpace(input.Username))
	if err != nil || !checkPassword(input.Password, storedHash) {
		writeError(w, http.StatusUnauthorized, "invalid username or password")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user, "token": s.createSession(user.ID)})
}

func (s *Server) profile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	userID, ok := s.userIDFromRequest(r)
	if !ok {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}
	user, err := s.users.findUserByID(userID)
	if errors.Is(err, sql.ErrNoRows) {
		writeError(w, http.StatusNotFound, "profile not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load profile")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (s *Server) listUsers(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	users, err := s.users.listUsers()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not load users")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": users})
}

func (s *Server) groups(w http.ResponseWriter, r *http.Request) {
	userID, ok := s.userIDFromRequest(r)
	if !ok {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}
	if r.Method == http.MethodPost {
		var input struct {
			Name string `json:"name"`
		}
		if !decodeJSON(w, r, &input) {
			return
		}
		input.Name = strings.TrimSpace(input.Name)
		if len(input.Name) < 2 {
			writeError(w, http.StatusBadRequest, "group name is required")
			return
		}
		codeBytes := make([]byte, 4)
		_, _ = rand.Read(codeBytes)
		code := strings.ToUpper(hex.EncodeToString(codeBytes))
		result, err := s.users.db.Exec("INSERT INTO groups (name, code) VALUES (?, ?)", input.Name, code)
		if err != nil {
			writeError(w, 500, "could not create group")
			return
		}
		id, _ := result.LastInsertId()
		_, err = s.users.db.Exec("INSERT INTO memberships (user_id, group_id) VALUES (?, ?)", userID, id)
		if err != nil {
			writeError(w, 500, "could not join group")
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"group": Group{ID: id, Name: input.Name, Code: code}})
		return
	}
	if r.Method != http.MethodGet {
		writeError(w, 405, "method not allowed")
		return
	}
	search := strings.TrimSpace(r.URL.Query().Get("search"))
	query := "SELECT g.id, g.name, g.code, g.created_at FROM groups g JOIN memberships m ON m.group_id=g.id WHERE m.user_id=?"
	args := []any{userID}
	if search != "" {
		query = "SELECT id, name, code, created_at FROM groups WHERE lower(name) LIKE lower(?) OR code = ?"
		args = []any{"%" + search + "%", strings.ToUpper(search)}
	}
	rows, err := s.users.db.Query(query, args...)
	if err != nil {
		writeError(w, 500, "could not load groups")
		return
	}
	defer rows.Close()
	groups := []Group{}
	for rows.Next() {
		var g Group
		if err := rows.Scan(&g.ID, &g.Name, &g.Code, &g.CreatedAt); err != nil {
			writeError(w, 500, "could not load groups")
			return
		}
		groups = append(groups, g)
	}
	writeJSON(w, 200, map[string]any{"groups": groups})
}

func (s *Server) joinGroup(w http.ResponseWriter, r *http.Request) {
	userID, ok := s.userIDFromRequest(r)
	if !ok {
		writeError(w, 401, "authentication required")
		return
	}
	if r.Method != http.MethodPost {
		writeError(w, 405, "method not allowed")
		return
	}
	var input struct {
		Code string `json:"code"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Code = strings.ToUpper(strings.TrimSpace(input.Code))
	var group Group
	if err := s.users.db.QueryRow("SELECT id,name,code,created_at FROM groups WHERE code=?", input.Code).Scan(&group.ID, &group.Name, &group.Code, &group.CreatedAt); err != nil {
		writeError(w, 404, "group not found")
		return
	}
	if _, err := s.users.db.Exec("INSERT OR IGNORE INTO memberships(user_id,group_id) VALUES(?,?)", userID, group.ID); err != nil {
		writeError(w, 500, "could not join group")
		return
	}
	writeJSON(w, 200, map[string]any{"group": group})
}

func (s *Server) groupResource(w http.ResponseWriter, r *http.Request) {
	userID, ok := s.userIDFromRequest(r)
	if !ok {
		writeError(w, 401, "authentication required")
		return
	}
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 3 {
		writeError(w, 404, "group route not found")
		return
	}
	groupID := parts[2]
	if len(parts) == 4 && parts[3] == "leave" && r.Method == http.MethodDelete {
		if _, err := s.users.db.Exec("DELETE FROM memberships WHERE user_id=? AND group_id=?", userID, groupID); err != nil {
			writeError(w, 500, "could not leave group")
			return
		}
		var memberCount int
		if err := s.users.db.QueryRow("SELECT COUNT(*) FROM memberships WHERE group_id=?", groupID).Scan(&memberCount); err != nil {
			writeError(w, 500, "could not check group members")
			return
		}
		if memberCount == 0 {
			_, _ = s.users.db.Exec("DELETE FROM group_quests WHERE group_id=?", groupID)
			_, _ = s.users.db.Exec("DELETE FROM memberships WHERE group_id=?", groupID)
			_, _ = s.users.db.Exec("DELETE FROM groups WHERE id=?", groupID)
		}
		writeJSON(w, 200, map[string]any{"deleted": memberCount == 0})
		return
	}
	var member int
	if err := s.users.db.QueryRow("SELECT 1 FROM memberships WHERE user_id=? AND group_id=?", userID, groupID).Scan(&member); err != nil {
		writeError(w, 403, "join this group first")
		return
	}
	if len(parts) == 4 && parts[3] == "join" && r.Method == http.MethodPost {
		writeError(w, 400, "use POST /api/groups/join")
		return
	}
	if len(parts) == 4 && parts[3] == "quests" {
		if r.Method == http.MethodGet {
			rows, err := s.users.db.Query("SELECT id,title,description,points,completed_by FROM group_quests WHERE group_id=? ORDER BY id DESC", groupID)
			if err != nil {
				writeError(w, 500, "could not load quests")
				return
			}
			defer rows.Close()
			quests := []map[string]any{}
			for rows.Next() {
				var id, points int
				var title, description string
				var completed sql.NullInt64
				rows.Scan(&id, &title, &description, &points, &completed)
				quests = append(quests, map[string]any{"id": id, "title": title, "description": description, "points": points, "completed": completed.Valid})
			}
			writeJSON(w, 200, map[string]any{"quests": quests})
			return
		}
		if r.Method == http.MethodPost {
			var q struct {
				Title       string `json:"title"`
				Description string `json:"description"`
				Points      int    `json:"points"`
			}
			if !decodeJSON(w, r, &q) {
				return
			}
			if q.Points == 0 {
				q.Points = 10
			}
			_, err := s.users.db.Exec("INSERT INTO group_quests(group_id,title,description,points) VALUES(?,?,?,?)", groupID, q.Title, q.Description, q.Points)
			if err != nil {
				writeError(w, 500, "could not create quest")
				return
			}
			writeJSON(w, 201, map[string]string{"status": "created"})
			return
		}
	}
	if len(parts) == 6 && parts[3] == "quests" && parts[5] == "complete" && r.Method == http.MethodPost {
		questID := parts[4]
		result, err := s.users.db.Exec("UPDATE group_quests SET completed_by=?, completed_at=CURRENT_TIMESTAMP WHERE id=? AND group_id=? AND completed_by IS NULL", userID, questID, groupID)
		if err != nil {
			writeError(w, 500, "could not complete quest")
			return
		}
		count, _ := result.RowsAffected()
		if count == 0 {
			writeError(w, 400, "quest is already complete or does not exist")
			return
		}
		writeJSON(w, 200, map[string]string{"status": "completed"})
		return
	}
	if len(parts) == 4 && parts[3] == "leaderboard" && r.Method == http.MethodGet {
		rows, err := s.users.db.Query("SELECT u.username, COALESCE(SUM(q.points),0) FROM users u JOIN memberships m ON m.user_id=u.id LEFT JOIN group_quests q ON q.group_id=m.group_id AND q.completed_by=u.id WHERE m.group_id=? GROUP BY u.id ORDER BY 2 DESC", groupID)
		if err != nil {
			writeError(w, 500, "could not load leaderboard")
			return
		}
		defer rows.Close()
		leaders := []map[string]any{}
		for rows.Next() {
			var name string
			var points int
			rows.Scan(&name, &points)
			leaders = append(leaders, map[string]any{"username": name, "points": points})
		}
		writeJSON(w, 200, map[string]any{"leaderboard": leaders})
		return
	}
	writeError(w, 404, "group route not found")
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) createSession(userID int64) string {
	bytes := make([]byte, 32)
	_, _ = rand.Read(bytes)
	token := hex.EncodeToString(bytes)
	s.mu.Lock()
	s.sessions[token] = userID
	s.mu.Unlock()
	return token
}

func (s *Server) userIDFromRequest(r *http.Request) (int64, bool) {
	value := strings.TrimSpace(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))
	s.mu.RLock()
	userID, ok := s.sessions[value]
	s.mu.RUnlock()
	return userID, ok && value != ""
}

func hashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	hash := sha256.Sum256(append(salt, []byte(password)...))
	return fmt.Sprintf("%s:%s", hex.EncodeToString(salt), hex.EncodeToString(hash[:])), nil
}

func checkPassword(password, stored string) bool {
	parts := strings.Split(stored, ":")
	if len(parts) != 2 {
		return false
	}
	salt, err := hex.DecodeString(parts[0])
	if err != nil {
		return false
	}
	hash := sha256.Sum256(append(salt, []byte(password)...))
	return hex.EncodeToString(hash[:]) == parts[1]
}

func withMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		frontendURL := os.Getenv("FRONTEND_URL")
		if frontendURL == "" {
			frontendURL = "http://localhost:8000"
		}
		w.Header().Set("Access-Control-Allow-Origin", frontendURL)
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	if err := json.NewDecoder(r.Body).Decode(target); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
