--Boogie Down with DJ KCool
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If you control a "Boogie Down" monster: Special Summon this card from your hand
	Boogie.AddSelfSummon(c,id,function(e,tp) return Duel.IsExistingMatchingCard(Boogie.IsDancer,tp,LOCATION_MZONE,0,1,nil) end)
	--Add 1 "Boogie Down" Spell/Trap from your Deck to your hand
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_TOHAND+CATEGORY_SEARCH)
	e2:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e2:SetProperty(EFFECT_FLAG_DELAY)
	e2:SetCountLimit(1,{id,1})
	e2:SetTarget(Boogie.SearchTarget(s.thfilter))
	e2:SetOperation(s.thop)
	Boogie.AddSummonTrigger(c,e2)
end
s.listed_series={SET_BOOGIE_DOWN}
function s.thfilter(c)
	return c:IsSetCard(SET_BOOGIE_DOWN) and c:IsSpellTrap() and c:IsAbleToHand()
end
function s.thop(e,tp)
	Boogie.Search(tp,s.thfilter)
	Boogie.ExtraLock(e,tp)
end
