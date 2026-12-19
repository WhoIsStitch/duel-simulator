--Boogie Down with Mr. Dance
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--Add 1 "Boogie Down" monster from your Deck to your hand, except this card's name
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_TOHAND+CATEGORY_SEARCH)
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetProperty(EFFECT_FLAG_DELAY)
	e1:SetCountLimit(1,{id,0})
	e1:SetTarget(Boogie.SearchTarget(s.thfilter))
	e1:SetOperation(s.thop)
	Boogie.AddSummonTrigger(c,e1)
	--Sent from the field to the GY: put a Boogie Token on your opponent's field
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_TOKEN)
	e2:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e2:SetProperty(EFFECT_FLAG_DELAY)
	e2:SetCode(EVENT_TO_GRAVE)
	e2:SetCountLimit(1,{id,1})
	e2:SetCondition(function(e) return e:GetHandler():IsPreviousLocation(LOCATION_ONFIELD) end)
	e2:SetTarget(Boogie.TokenTarget(1))
	e2:SetOperation(Boogie.TokenOperation(1))
	c:RegisterEffect(e2)
end
s.listed_series={SET_BOOGIE_DOWN}
s.listed_names={TOKEN_BOOGIE}
function s.thfilter(c)
	return c:IsSetCard(SET_BOOGIE_DOWN) and c:IsMonster() and not c:IsCode(id) and c:IsAbleToHand()
end
function s.thop(e,tp)
	Boogie.Search(tp,s.thfilter)
	Boogie.ExtraLock(e,tp)
end
