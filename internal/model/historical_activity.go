package model

type HistoricalActivity struct {
	ID       uint64
	Batch    string    `gorm:"size:64;uniqueIndex:idx_historical_activity_source"`
	Position int       `gorm:"uniqueIndex:idx_historical_activity_source"`
	Cells    [9]string `gorm:"serializer:json;type:text;not null"`
}
