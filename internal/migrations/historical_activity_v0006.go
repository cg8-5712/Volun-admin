package migrations

import (
	"gorm.io/gorm"
	"volun-data/internal/model"
)

func historicalActivityV6(db *gorm.DB) error {
	return db.AutoMigrate(&model.HistoricalActivity{})
}
